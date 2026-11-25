var __esm = (fn, res, err) => () => {
  if (fn)
    try {
      res = fn(fn = 0);
    } catch (e) {
      err = [e];
    }
  if (err)
    throw err[0];
  return res;
};

// vendor/spryte-dist/backend.js
function pixel(v) {
  return Math.floor(v + 0.5);
}

// vendor/spryte-dist/color.js
function toRGBA(color) {
  if (typeof color === "number")
    return color >>> 0;
  const hit = cache.get(color);
  if (hit !== undefined)
    return hit;
  const value = parse(color);
  if (cache.size > 512)
    cache.clear();
  cache.set(color, value);
  return value;
}
function parse(input) {
  let hex = input.trim();
  if (hex.startsWith("#")) {
    hex = hex.slice(1);
    if (hex.length === 3 || hex.length === 4)
      hex = [...hex].map((c) => c + c).join("");
    if (hex.length === 6)
      hex += "ff";
    if (hex.length === 8 && /^[0-9a-f]{8}$/i.test(hex))
      return Number.parseInt(hex, 16) >>> 0;
  }
  return parseCss(input);
}
function parseCss(input) {
  if (probe === undefined) {
    const canvas = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(1, 1) : document.createElement("canvas");
    probe = canvas.getContext("2d", { willReadFrequently: true });
  }
  if (!probe)
    throw new Error(`Cannot parse colour "${input}" without a 2D canvas; use hex`);
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = "#000";
  probe.fillStyle = input;
  probe.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0, a = 0] = probe.getImageData(0, 0, 1, 1).data;
  return (r << 24 | g << 16 | b << 8 | a) >>> 0;
}
function rgbaToCss(rgba, alphaScale = 1) {
  const a = (rgba & 255) / 255 * alphaScale;
  return `rgba(${rgba >>> 24},${rgba >>> 16 & 255},${rgba >>> 8 & 255},${a})`;
}
var cache, probe;
var init_color = __esm(() => {
  cache = new Map;
});

// vendor/spryte-dist/copies.js
function valueAt(c, field, i) {
  return typeof field === "number" ? c.positions[i * c.stride + field] : field[i];
}
function frameAt(c, i) {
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
function placeAt(m, w, h, x, y, ox, oy, sx, sy, r, out) {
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
function copyAt(c, i, out, f) {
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
  const each = color === undefined ? 4294967295 : typeof color === "number" ? c.bits[i * c.stride + color] : color[i];
  return each === 4294967295 ? c.color : multiply(c.color, each);
}
function multiply(x, y) {
  const ch = (shift) => Math.round((x >>> shift & 255) * (y >>> shift & 255) / 255);
  return (ch(24) << 24 | ch(16) << 16 | ch(8) << 8 | ch(0)) >>> 0;
}
var init_copies = () => {};

// vendor/spryte-dist/target.js
class RenderTarget {
  width;
  height;
  format;
  constructor(width, height, format = "rgba8") {
    this.width = width;
    this.height = height;
    this.format = format;
    if (!(Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0))
      throw new Error(`spryte: render target size must be positive whole pixels, got ${width}×${height}`);
  }
}

// vendor/spryte-dist/ktx2.js
class CompressedTexture {
  width;
  height;
  format;
  levels;
  premultiplied;
  constructor(width, height, format, levels, premultiplied) {
    this.width = width;
    this.height = height;
    this.format = format;
    this.levels = levels;
    this.premultiplied = premultiplied;
  }
}
var init_ktx2 = () => {};

// vendor/spryte-dist/canvas2d.js
class Canvas2DBackend {
  kind = "2d";
  raw;
  ctx;
  screen;
  screenScale = 1;
  surfaces = new WeakMap;
  target = null;
  warnedShader = false;
  warnedCompressed = false;
  warnedFilter = false;
  scale = 1;
  smoothing;
  scratch;
  shades = new WeakMap;
  memo = null;
  clipped = false;
  blendMode = "normal";
  constructor(ctx) {
    this.ctx = ctx;
    this.screen = ctx;
    this.raw = { kind: "2d", ctx };
  }
  begin(clear, width, height, scale) {
    this.ctx = this.screen;
    this.target = null;
    this.scale = scale;
    this.screenScale = scale;
    const ctx = this.ctx;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    if (clear === null)
      return;
    if ((clear & 255) < 255)
      ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = rgbaToCss(clear);
    ctx.fillRect(0, 0, width, height);
  }
  quad(m, src, sx, sy, sw, sh, color, flash, smooth) {
    if (src !== null && src === this.target)
      throw new Error("spryte: can't draw a render target into itself");
    const ctx = this.ctx;
    const s = this.scale;
    ctx.setTransform(m[0] * s, m[1] * s, m[2] * s, m[3] * s, m[4] * s, m[5] * s);
    if (!src) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = rgbaToCss(color);
      ctx.fillRect(0, 0, 1, 1);
      return;
    }
    if (this.smoothing !== smooth) {
      ctx.imageSmoothingEnabled = smooth;
      this.smoothing = smooth;
    }
    const image = this.drawable(src);
    if (!image)
      return;
    ctx.globalAlpha = (color & 255) / 255;
    const rgb = color >>> 8;
    if (rgb === 16777215 && !(flash > 0))
      ctx.drawImage(image, sx, sy, sw, sh, 0, 0, 1, 1);
    else
      ctx.drawImage(this.shaded(image, src instanceof RenderTarget, sx, sy, sw, sh, rgb, flash), 0, 0, sw, sh, 0, 0, 1, 1);
  }
  quads(t, m, positions, count, src, sx, sy, sw, sh, color, flash, smooth, snap) {
    const q = [t[0], t[1], t[2], t[3], 0, 0];
    for (let i = 0;i < count; i++) {
      const x = positions[i * 2];
      const y = positions[i * 2 + 1];
      q[4] = t[4] + m[0] * x + m[2] * y;
      q[5] = t[5] + m[1] * x + m[3] * y;
      if (snap) {
        q[4] = pixel(q[4]);
        q[5] = pixel(q[5]);
      }
      this.quad(q, src, sx, sy, sw, sh, color, flash, smooth);
    }
  }
  copies(c) {
    const q = [1, 0, 0, 1, 0, 0];
    for (let i = 0;i < c.count; i++) {
      const f = frameAt(c, i);
      const color = copyAt(c, i, q, f);
      this.quad(q, f.image, f.x, f.y, f.w, f.h, color, c.flash, c.smooth);
    }
  }
  mesh(m, src, sx, sy, sw, sh, xy, uv, indices, icount, color, flash, smooth) {
    if (src === this.target)
      throw new Error("spryte: can't draw a render target into itself");
    const ctx = this.ctx;
    const s = this.scale;
    if (this.smoothing !== smooth) {
      ctx.imageSmoothingEnabled = smooth;
      this.smoothing = smooth;
    }
    const image = this.drawable(src);
    if (!image)
      return;
    const rgb = color >>> 8;
    const plain = rgb === 16777215 && !(flash > 0);
    const tex = plain ? image : this.shaded(image, src instanceof RenderTarget, sx, sy, sw, sh, rgb, flash);
    const pad = 0.5 / (s * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1);
    const n = xy.length >> 1;
    for (let t = 0;t + 2 < icount; t += 3) {
      const i0 = indices ? indices[t] : t;
      const i1 = indices ? indices[t + 1] : t + 1;
      const i2 = indices ? indices[t + 2] : t + 2;
      if (!(i0 >= 0 && i0 < n && i1 >= 0 && i1 < n && i2 >= 0 && i2 < n))
        throw new Error(`spryte: mesh index out of range in triangle ${t / 3} (${n} vertices)`);
      const x0 = xy[i0 * 2];
      const y0 = xy[i0 * 2 + 1];
      const x1 = xy[i1 * 2];
      const y1 = xy[i1 * 2 + 1];
      const x2 = xy[i2 * 2];
      const y2 = xy[i2 * 2 + 1];
      const u0 = uv[i0 * 2];
      const v0 = uv[i0 * 2 + 1];
      const u1 = uv[i1 * 2];
      const v1 = uv[i1 * 2 + 1];
      const u2 = uv[i2 * 2];
      const v2 = uv[i2 * 2 + 1];
      const du1 = u1 - u0;
      const dv1 = v1 - v0;
      const du2 = u2 - u0;
      const dv2 = v2 - v0;
      const det = du1 * dv2 - du2 * dv1;
      if (det === 0)
        continue;
      const dx1 = x1 - x0;
      const dy1 = y1 - y0;
      const dx2 = x2 - x0;
      const dy2 = y2 - y0;
      const a = (dx1 * dv2 - dx2 * dv1) / det;
      const b = (dy1 * dv2 - dy2 * dv1) / det;
      const c = (dx2 * du1 - dx1 * du2) / det;
      const d = (dy2 * du1 - dy1 * du2) / det;
      const cx = (x0 + x1 + x2) / 3;
      const cy = (y0 + y1 + y2) / 3;
      ctx.save();
      ctx.setTransform(m[0] * s, m[1] * s, m[2] * s, m[3] * s, m[4] * s, m[5] * s);
      ctx.beginPath();
      grow(ctx, x0, y0, cx, cy, pad, true);
      grow(ctx, x1, y1, cx, cy, pad, false);
      grow(ctx, x2, y2, cx, cy, pad, false);
      ctx.closePath();
      ctx.clip();
      ctx.transform(a, b, c, d, x0 - a * u0 - c * v0, y0 - b * u0 - d * v0);
      ctx.globalAlpha = (color & 255) / 255;
      if (plain)
        ctx.drawImage(tex, sx, sy, sw, sh, 0, 0, sw, sh);
      else
        ctx.drawImage(tex, 0, 0, sw, sh, 0, 0, sw, sh);
      ctx.restore();
    }
  }
  path(m, points, n, closed, width, color) {
    if (n < 2)
      return;
    const ctx = this.ctx;
    const s = this.scale;
    ctx.setTransform(m[0] * s, m[1] * s, m[2] * s, m[3] * s, m[4] * s, m[5] * s);
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 1;i < n; i++)
      ctx.lineTo(points[i * 2], points[i * 2 + 1]);
    if (closed || width === 0)
      ctx.closePath();
    if (width === 0) {
      ctx.fillStyle = rgbaToCss(color);
      ctx.fill();
    } else {
      ctx.strokeStyle = rgbaToCss(color);
      ctx.lineWidth = width;
      ctx.lineJoin = "miter";
      ctx.miterLimit = 4;
      ctx.lineCap = "butt";
      ctx.stroke();
    }
  }
  setBlend(mode) {
    this.blendMode = mode;
    this.ctx.globalCompositeOperation = COMPOSITE[mode];
  }
  setClip(rect) {
    const ctx = this.ctx;
    if (this.clipped) {
      ctx.restore();
      this.clipped = false;
      this.smoothing = undefined;
      this.setBlend(this.blendMode);
    }
    if (!rect)
      return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.rect(rect.x, rect.y, rect.w, rect.h);
    ctx.clip();
    this.clipped = true;
  }
  end() {
    this.setClip(null);
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.globalAlpha = 1;
  }
  resize() {
    this.smoothing = undefined;
  }
  invalidate(src) {
    this.shades.delete(src);
    if (this.memo?.src === src)
      this.memo = null;
  }
  dispose() {
    this.memo = null;
  }
  setTarget(target, clear, width, _height) {
    this.ctx = target ? this.surface(target).getContext("2d") : this.screen;
    this.target = target;
    this.scale = target ? target.width / width : this.screenScale;
    this.smoothing = undefined;
    this.setBlend(this.blendMode);
    if (target && clear !== null) {
      const ctx = this.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, target.width, target.height);
      if ((clear & 255) !== 0) {
        ctx.fillStyle = rgbaToCss(clear);
        ctx.fillRect(0, 0, target.width, target.height);
      }
    }
  }
  setFilter(css) {
    if (css !== "none" && !canvasFilters()) {
      if (!this.warnedFilter) {
        this.warnedFilter = true;
        console.warn("spryte: this browser's Canvas 2D ignores ctx.filter, so filters draw unfiltered on the fallback");
      }
      return;
    }
    this.ctx.filter = css;
  }
  drawable(src) {
    if (src instanceof RenderTarget)
      return this.surface(src);
    if (!(src instanceof CompressedTexture))
      return src;
    if (!this.warnedCompressed) {
      this.warnedCompressed = true;
      console.warn("spryte: compressed textures need WebGL2; the Canvas 2D fallback skips them, so load a PNG there");
    }
    return null;
  }
  setShader(shader) {
    if (shader && !this.warnedShader) {
      this.warnedShader = true;
      console.warn("spryte: custom shaders need WebGL2; the Canvas 2D fallback draws without them");
    }
  }
  disposeTarget(target) {
    if (target === this.target)
      throw new Error("spryte: can't dispose a render target while drawing into it");
    const surface = this.surfaces.get(target);
    if (!surface)
      return;
    surface.width = 0;
    surface.height = 0;
    this.surfaces.delete(target);
  }
  surface(target) {
    let surface = this.surfaces.get(target);
    if (!surface) {
      surface = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(target.width, target.height) : document.createElement("canvas");
      surface.width = target.width;
      surface.height = target.height;
      this.surfaces.set(target, surface);
    }
    return surface;
  }
  shaded(src, live, x, y, w, h, rgb, flash) {
    const f = Math.round(Math.min(1, Math.max(0, flash || 0)) * 255);
    const m = this.memo;
    if (!live && m && m.src === src && m.x === x && m.y === y && m.w === w && m.h === h && m.rgb === rgb && m.f === f)
      return m.out;
    const key = `${x},${y},${w},${h},${rgb},${f}`;
    let cache = live ? undefined : this.shades.get(src);
    const hit = cache?.get(key);
    if (hit && cache) {
      cache.delete(key);
      cache.set(key, hit);
      this.memo = { src, x, y, w, h, rgb, f, out: hit };
      return hit;
    }
    const pw = Math.ceil(w);
    const ph = Math.ceil(h);
    const out = live ? this.scratchCanvas(pw, ph) : newSurface(pw, ph);
    const octx = out.getContext("2d", { willReadFrequently: true });
    if (!octx)
      return out;
    octx.globalCompositeOperation = "copy";
    octx.imageSmoothingEnabled = false;
    octx.drawImage(src, x, y, w, h, 0, 0, w, h);
    const data = octx.getImageData(0, 0, pw, ph);
    const d = data.data;
    const r = rgb >>> 16 & 255;
    const g = rgb >>> 8 & 255;
    const b = rgb & 255;
    for (let i = 0;i < d.length; i += 4) {
      d[i] = mixWhite(d[i] * r / 255, f);
      d[i + 1] = mixWhite(d[i + 1] * g / 255, f);
      d[i + 2] = mixWhite(d[i + 2] * b / 255, f);
    }
    octx.putImageData(data, 0, 0);
    if (!live) {
      if (!cache) {
        cache = new Map;
        this.shades.set(src, cache);
      }
      if (cache.size >= SHADE_LIMIT)
        cache.delete(cache.keys().next().value);
      cache.set(key, out);
      this.memo = { src, x, y, w, h, rgb, f, out };
    }
    return out;
  }
  scratchCanvas(w, h) {
    if (!this.scratch)
      this.scratch = newSurface(w, h);
    if (this.scratch.width < w)
      this.scratch.width = w;
    if (this.scratch.height < h)
      this.scratch.height = h;
    return this.scratch;
  }
}
function newSurface(w, h) {
  if (typeof OffscreenCanvas !== "undefined")
    return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
function mixWhite(c, f) {
  return Math.round(c + (255 - c) * f / 255);
}
function canvasFilters() {
  if (filtersWork === undefined) {
    const c = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(1, 1) : document.createElement("canvas");
    const g = c.getContext("2d", { willReadFrequently: true });
    if (!g) {
      filtersWork = false;
      return false;
    }
    g.filter = "grayscale(1)";
    g.fillStyle = "#f00";
    g.fillRect(0, 0, 1, 1);
    const [r, gr] = g.getImageData(0, 0, 1, 1).data;
    filtersWork = r !== undefined && r === gr;
  }
  return filtersWork;
}
function grow(ctx, x, y, cx, cy, pad, first) {
  const len = Math.hypot(x - cx, y - cy) || 1;
  const px = x + (x - cx) / len * pad;
  const py = y + (y - cy) / len * pad;
  if (first)
    ctx.moveTo(px, py);
  else
    ctx.lineTo(px, py);
}
var SHADE_LIMIT = 1024, filtersWork, COMPOSITE;
var init_canvas2d = __esm(() => {
  init_color();
  init_copies();
  init_ktx2();
  COMPOSITE = {
    normal: "source-over",
    add: "lighter",
    multiply: "multiply",
    screen: "screen",
    erase: "destination-out",
    mask: "destination-in"
  };
});

// ../../src/game/war/battle-scene-model.ts
var SCENE_TURRET_DEFENDER_KINDS = ["chaingun", "rocket-turret", "thunder-turret"];
var SCENE_TURRET_ATTACKER_KINDS = ["plasma-lance", "flak-turret", "chaingun"];
function sceneTurretKind(t) {
  if (t.kind)
    return t.kind;
  const table = t.side === "defender" ? SCENE_TURRET_DEFENDER_KINDS : SCENE_TURRET_ATTACKER_KINDS;
  return table[Math.abs(hashStr(t.id)) % table.length];
}
var VECTOR_LANES = {
  MAIN: { x: 0.75, spread: 0.3 },
  FLANK_LEFT: { x: 0.33, spread: 0.18 },
  FLANK_RIGHT: { x: 1.17, spread: 0.18 },
  REAR: { x: 0.75, spread: 0.22 },
  RESERVE: { x: 0.75, spread: 0.18 }
};
var WORLD_W = 1.5;
var WORLD_H = 1.5;
var WORLD_CX = WORLD_W / 2;
var WORLD_CY = WORLD_H / 2;
var WORLD_FIT_ZOOM = 1 / WORLD_W;
var VECTOR_LEAN = {
  MAIN: 0.12,
  FLANK_LEFT: 0.12,
  FLANK_RIGHT: 0.12,
  REAR: 0.24,
  RESERVE: 0.48
};
var THUNDER_LEAN = 0.36;
function clampWorldX(x) {
  return Math.max(0.06, Math.min(WORLD_W - 0.06, x));
}
function clampWorldY(y) {
  return Math.max(0.06, Math.min(WORLD_H - 0.06, y));
}
function terrainFor(seed) {
  const rnd = mulberry32(seed ^ 517194);
  const kinds = ["ridge", "rocks", "ruins"];
  const n = 6 + Math.floor(rnd() * 3);
  const out = [];
  for (let i = 0;i < n; i++) {
    out.push({
      id: `tf${i}`,
      kind: kinds[Math.floor(rnd() * kinds.length)],
      x: 0.15 + rnd() * (WORLD_W - 0.3),
      y: 0.15 + rnd() * (WORLD_H - 0.3),
      r: 0.1 + rnd() * 0.08
    });
  }
  return out;
}
var BATTLE_CLOCK_BUDGET_S = 660;
var CLOCK_END_S = 90 + BATTLE_CLOCK_BUDGET_S;
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0;i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
var VECTOR_PLAYER = {
  MAIN: 0,
  FLANK_LEFT: 1,
  FLANK_RIGHT: 2,
  REAR: 3,
  RESERVE: 4
};
function buildUnits(seed) {
  const rnd = mulberry32(seed);
  const units = [];
  let n = 0;
  const specs = [];
  for (const side of ["attacker", "defender"]) {
    specs.push({ side, vector: "MAIN", kinds: ["bulwark", "bulwark", "reaver", "longeye"], count: 14, enterAtS: 30 });
    specs.push({ side, vector: "FLANK_LEFT", kinds: ["reaver", "reaver", "longeye"], count: 7, enterAtS: 34 });
    specs.push({ side, vector: "FLANK_RIGHT", kinds: ["reaver", "longeye", "longeye"], count: 7, enterAtS: 38 });
    specs.push({ side, vector: "REAR", kinds: ["thunder", "warden", "warden", "bulwark"], count: 6, enterAtS: side === "attacker" ? 300 : 240 });
    specs.push({ side, vector: "RESERVE", kinds: ["bulwark", "reaver", "warden"], count: 6, enterAtS: 480, onCall: true });
  }
  for (const s of specs) {
    const lane = VECTOR_LANES[s.vector];
    const dir = s.side === "attacker" ? 1 : -1;
    const backY = s.side === "attacker" ? WORLD_H - 0.08 : 0.08;
    for (let i = 0;i < s.count; i++) {
      const kind = s.kinds[Math.floor(rnd() * s.kinds.length)];
      const roll = rnd();
      let tier = roll < 0.25 ? 1 : roll < 0.6 ? 2 : roll < 0.9 ? 3 : 4;
      if (kind === "thunder" && tier === 1)
        tier = 2;
      const lean = kind === "thunder" ? THUNDER_LEAN : VECTOR_LEAN[s.vector];
      const fightY = WORLD_CY + dir * lean + (rnd() - 0.5) * 0.1;
      const stageX = clampWorldX(lane.x + (rnd() - 0.5) * 2 * lane.spread);
      const tx = clampWorldX(lane.x + (rnd() - 0.5) * 2 * lane.spread);
      units.push({
        id: `u${n++}`,
        side: s.side,
        kind,
        tier,
        vector: s.vector,
        squadId: s.side === "attacker" ? `A${VECTOR_PLAYER[s.vector]}` : "D",
        x: stageX,
        y: Math.max(0.04, Math.min(WORLD_H - 0.04, backY + (rnd() - 0.5) * 0.06)),
        tx,
        ty: clampWorldY(fightY),
        hp01: 1,
        state: "staging",
        enterAtS: s.enterAtS,
        ...s.onCall ? { onCall: true } : {}
      });
    }
  }
  return units;
}
function buildDemoScene(nowMs) {
  const seed = 1337;
  const troops = { attacker: 5200, defender: 4800 };
  const units = buildUnits(seed);
  const rnd = mulberry32(seed ^ 40503);
  const turrets = [];
  for (let i = 0;i < 4; i++) {
    const defender = i < 3;
    turrets.push({
      id: `t${i}`,
      side: defender ? "defender" : "attacker",
      x: defender ? 0.45 + i % 3 * 0.3 + (rnd() - 0.5) * 0.08 : 0.75 + (rnd() - 0.5) * 0.1,
      y: defender ? 0.5 + (rnd() - 0.5) * 0.08 : 1 + (rnd() - 0.5) * 0.08,
      aim: defender ? Math.PI / 2 : -Math.PI / 2,
      hp01: 1,
      kind: defender ? SCENE_TURRET_DEFENDER_KINDS[i] : "plasma-lance"
    });
  }
  return {
    id: "demo-battle",
    name: "Practice engagement — Muster Flats",
    attackerName: "Ashen Vanguard",
    defenderName: "Chorus Garrison",
    tier: "Practice",
    units,
    turrets,
    lonDeg: -84.4,
    t0: nowMs,
    seed,
    troops,
    terrain: terrainFor(seed)
  };
}

// ../../src/game/war/pov-projection.ts
var POV_FEET_PER_UNIT = 500;
var POV_HOVER_FEET = 140;
var POV_HOVER_UNITS = POV_HOVER_FEET / POV_FEET_PER_UNIT;
var POV_MAX_DEPTH = 2.6;
var POV_TELESCOPE_FEET = 1000;
var POV_ALT_MAX_UNITS = POV_TELESCOPE_FEET / POV_FEET_PER_UNIT;
var POV_ZOOM_FLOOR = 0.25;
var POV_ZOOM_OUT_EXP = Math.log(POV_HOVER_UNITS / POV_ALT_MAX_UNITS) / Math.log(POV_ZOOM_FLOOR);
var POV_DEFAULTS = {
  vfov: 1,
  pitch: 0.3,
  heading: 0
};
function createPovCamera(x, y) {
  return {
    x,
    y,
    h: POV_HOVER_UNITS,
    heading: POV_DEFAULTS.heading,
    pitch: POV_DEFAULTS.pitch,
    vfov: POV_DEFAULTS.vfov
  };
}
function povFocal(viewH, vfov) {
  return viewH / 2 / Math.tan(vfov / 2);
}
var NEAR = 0.02;
function projectPoint(cam, viewW, viewH, wx, wy, wz = 0) {
  const fx = Math.sin(cam.heading);
  const fy = -Math.cos(cam.heading);
  const rx = Math.cos(cam.heading);
  const ry = Math.sin(cam.heading);
  const dx = wx - cam.x;
  const dy = wy - cam.y;
  const dz = wz - cam.h;
  const xc = dx * rx + dy * ry;
  const zc = dx * fx + dy * fy;
  const cp = Math.cos(cam.pitch);
  const sp = Math.sin(cam.pitch);
  const depth = zc * cp - dz * sp;
  const up = zc * sp + dz * cp;
  const f = povFocal(viewH, cam.vfov);
  if (depth <= NEAR) {
    return { sx: 0, sy: 0, depth, scale: 0, visible: false };
  }
  return {
    sx: viewW / 2 + f * xc / depth,
    sy: viewH / 2 - f * up / depth,
    depth,
    scale: f / depth,
    visible: true
  };
}
function horizonY(cam, viewH) {
  const f = povFocal(viewH, cam.vfov);
  return viewH / 2 - f * Math.tan(cam.pitch);
}
function groundEllipse(cam, viewW, viewH, wx, wy, r) {
  const c = projectPoint(cam, viewW, viewH, wx, wy, 0);
  if (!c.visible)
    return null;
  const fx = Math.sin(cam.heading);
  const fy = -Math.cos(cam.heading);
  const rxP = projectPoint(cam, viewW, viewH, wx + Math.cos(cam.heading) * r, wy + Math.sin(cam.heading) * r, 0);
  const ryP = projectPoint(cam, viewW, viewH, wx + fx * r, wy + fy * r, 0);
  const rx = rxP.visible ? Math.abs(rxP.sx - c.sx) : r * c.scale;
  const ry = ryP.visible ? Math.abs(ryP.sy - c.sy) : r * c.scale * 0.3;
  return { sx: c.sx, sy: c.sy, rx: Math.max(1, rx), ry: Math.max(0.6, ry), depth: c.depth };
}
var POV_ORBIT_DIST = POV_HOVER_UNITS / Math.sin(POV_DEFAULTS.pitch);
var POV_ORBIT_ELEV_MIN = 5 * Math.PI / 180;
var POV_ORBIT_ELEV_MAX = 85 * Math.PI / 180;
var POV_ORBIT_AZ_PER_PX = Math.PI * 2 / 720;
var POV_ORBIT_EL_PER_PX = (POV_ORBIT_ELEV_MAX - POV_ORBIT_ELEV_MIN) / 560;

// ../../src/game/war/unit-sprites.ts
var FRONT_MAX_RAD = Math.PI / 3;
var BACK_MIN_RAD = 2 * Math.PI / 3;
function normalizeAngle(a) {
  let r = a % (Math.PI * 2);
  if (r <= -Math.PI)
    r += Math.PI * 2;
  else if (r > Math.PI)
    r -= Math.PI * 2;
  return r;
}
function relativeAngle(headingAngle, viewerAngle) {
  return normalizeAngle(headingAngle - viewerAngle);
}
function sideFlipFor(headingAngle, screenRightAngle) {
  return Math.cos(headingAngle - screenRightAngle) < 0;
}
function facingFor(headingAngle, viewerAngle, screenRightAngle) {
  const absRel = Math.abs(relativeAngle(headingAngle, viewerAngle));
  const dir = absRel <= FRONT_MAX_RAD ? "front" : absRel >= BACK_MIN_RAD ? "back" : "side";
  return { dir, flip: dir === "side" ? sideFlipFor(headingAngle, screenRightAngle) : false, absRel };
}
var ART_ROOT = "/art/battle/units";
function spritePath(race, kind, dir) {
  return `${ART_ROOT}/${race}/${kind}-${dir}.webp`;
}
function sharedSpritePath(kind) {
  return `${ART_ROOT}/${kind}.webp`;
}
function raceSpriteKey(race, kind, dir) {
  return `${race}|${kind}|${dir}`;
}
function sharedSpriteKey(kind) {
  return `shared|${kind}`;
}
function resolveSprite(available, race, kind, dir) {
  const has = typeof available === "function" ? available : (k) => available.has(k);
  if (race) {
    const wanted = raceSpriteKey(race, kind, dir);
    if (has(wanted))
      return { key: wanted, raceArt: true, dir };
    if (dir !== "front") {
      const front = raceSpriteKey(race, kind, "front");
      if (has(front))
        return { key: front, raceArt: true, dir: "front" };
    }
  }
  const shared = sharedSpriteKey(kind);
  if (has(shared))
    return { key: shared, raceArt: false, dir: "front" };
  return null;
}

// ../../src/game/turret-art.ts
var TURRET_SPRITES = {
  chaingun: "/art/turrets/sprites/chaingun.webp",
  "rocket-turret": "/art/turrets/sprites/rocket-turret.webp",
  "longeye-post": "/art/turrets/sprites/longeye-post.webp",
  "supply-turret": "/art/turrets/sprites/supply-turret.webp",
  "plasma-lance": "/art/turrets/sprites/plasma-lance.webp",
  "emp-turret": "/art/turrets/sprites/emp-turret.webp",
  "flak-turret": "/art/turrets/sprites/flak-turret.webp",
  "thunder-turret": "/art/turrets/sprites/thunder-turret.webp",
  "targeting-array": "/art/turrets/sprites/targeting-array.webp",
  "aegis-interceptor": "/art/turrets/sprites/aegis-interceptor.webp",
  "radar-tower": "/art/turrets/sprites/radar-tower.webp",
  "graviton-turret": "/art/turrets/sprites/graviton-turret.webp",
  trebuchet: "/art/turrets/sprites/trebuchet.webp",
  "beam-turret": "/art/turrets/sprites/beam-turret.webp"
};
function turretSpriteUrl(kind) {
  return TURRET_SPRITES[kind] ?? TURRET_SPRITES.chaingun;
}

// field.ts
var VIEW_W = 720;
var VIEW_H = 1604;
var ATTACKER_RACE = "draconians";
var DEFENDER_RACE = "chorus";
var RACES = [ATTACKER_RACE, DEFENDER_RACE];
var UNIT_KINDS = ["bulwark", "reaver", "longeye", "thunder", "warden"];
var SPRITE_DIRS = ["front", "back", "side"];
var DEMO_TURRET_KINDS = ["chaingun", "rocket-turret", "thunder-turret", "plasma-lance", "flak-turret"];
var TURRET_KIND_KEY = (kind) => `turretkind|${kind}`;
function imageManifest() {
  const m = new Map;
  for (const race of RACES) {
    for (const kind of [...UNIT_KINDS, "turret"]) {
      for (const dir of SPRITE_DIRS)
        m.set(raceSpriteKey(race, kind, dir), spritePath(race, kind, dir));
    }
  }
  for (const kind of [...UNIT_KINDS, "turret"])
    m.set(sharedSpriteKey(kind), sharedSpritePath(kind));
  for (const kind of DEMO_TURRET_KINDS)
    m.set(TURRET_KIND_KEY(kind), turretSpriteUrl(kind));
  return m;
}
async function loadImages() {
  const manifest = imageManifest();
  const imgs = new Map;
  const available = new Set;
  await Promise.all([...manifest.entries()].map(([key, url]) => new Promise((done) => {
    const im = new Image;
    im.onload = () => {
      imgs.set(key, im);
      available.add(key);
      done();
    };
    im.onerror = () => done();
    im.src = url;
  })));
  return { img: (k) => imgs.get(k) ?? null, available };
}
function rngMake(seed) {
  return { s: seed >>> 0 };
}
function rngNext(r) {
  r.s = r.s + 1831565813 | 0;
  let t = r.s;
  t = Math.imul(t ^ t >>> 15, 1 | t);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
var SPEED = { bulwark: 0.028, reaver: 0.04, longeye: 0.03, thunder: 0.016, warden: 0.03, turret: 0 };
var FIRE_INTERVAL = { bulwark: 0.5, reaver: 0.35, longeye: 1.4, thunder: 2.2, warden: 0.6 };
var ENGAGE_R = 0.5;
var FIRE_FROM_S = 75;
var TURRET_RANGE = 0.9;
var TURRET_INTERVAL = 1.6;
function simUnitFrom(u, dx = 0, dy = 0, dEnter = 0) {
  return {
    id: u.id,
    side: u.side,
    kind: u.kind,
    x: u.x + dx,
    y: u.y + dy,
    tx: u.tx + dx,
    ty: u.ty + dy,
    hp01: 1,
    enterAtS: u.enterAtS + dEnter,
    state: "staging",
    heading: u.side === "attacker" ? -Math.PI / 2 : Math.PI / 2,
    nextFireS: 0,
    phase: 0,
    shield01: 0,
    shieldMax: 0
  };
}
var SWARM_COPIES = 20;
function fieldBuildStart(density, unitCap = Infinity, countUnits = false) {
  const scene = buildDemoScene(0);
  const copies = density === "battle" ? 1 : SWARM_COPIES;
  const totalUnits = Math.min(unitCap, scene.units.length * copies);
  const copiesNeeded = Math.max(1, Math.ceil(totalUnits / scene.units.length));
  return {
    scene,
    cam: createPovCamera(0.75, 1.64),
    rng: rngMake(scene.seed ^ 721077),
    jr: density === "swarm" ? mulberry32(scene.seed ^ 24301) : null,
    units: [],
    turrets: [],
    copies: copiesNeeded,
    unitCap,
    countUnits,
    nextCopy: 0,
    density,
    total: countUnits ? totalUnits : totalUnits + scene.turrets.length * copiesNeeded
  };
}
function fieldBuildChunk(b) {
  const k = b.nextCopy++;
  const { scene } = b;
  if (!b.jr) {
    for (const u of scene.units) {
      if (b.units.length < b.unitCap)
        b.units.push(simUnitFrom(u));
    }
    for (const tr of scene.turrets)
      b.turrets.push({ id: tr.id, side: tr.side, kind: sceneTurretKind(tr), x: tr.x, y: tr.y, hp01: 1, nextFireS: FIRE_FROM_S });
  } else {
    const jx = (b.jr() - 0.5) * 0.6, jy = (b.jr() - 0.5) * 0.12;
    for (const u of scene.units) {
      if (b.units.length >= b.unitCap)
        break;
      const su = simUnitFrom(u, jx, jy, k % 5 * 2);
      su.id = `${u.id}x${k}`;
      b.units.push(su);
    }
    for (const tr of scene.turrets) {
      b.turrets.push({ id: `${tr.id}x${k}`, side: tr.side, kind: sceneTurretKind(tr), x: tr.x + jx, y: tr.y + jy, hp01: 1, nextFireS: FIRE_FROM_S });
    }
  }
  return b.units.length + b.turrets.length;
}
function fieldBuildFinish(b) {
  const { units, turrets, rng } = b;
  for (const u of units) {
    u.phase = rngNext(rng) * Math.PI * 2;
    u.nextFireS = FIRE_FROM_S + rngNext(rng) * (FIRE_INTERVAL[u.kind] ?? 0.5);
  }
  return { scene: b.scene, cam: b.cam, units, turrets, tracers: [], shells: [], flashes: [], blooms: [], scorches: [], rng, t: 0, density: b.density };
}
function buildField(density) {
  const b = fieldBuildStart(density);
  while (b.nextCopy < b.copies)
    fieldBuildChunk(b);
  return fieldBuildFinish(b);
}
var nextPaint = () => new Promise((r) => requestAnimationFrame(() => r()));
async function drainBuild(b, onProgress) {
  onProgress?.(0, b.total);
  while (b.nextCopy < b.copies) {
    const entities = fieldBuildChunk(b);
    onProgress?.(b.countUnits ? b.units.length : entities, b.total);
    if (b.nextCopy < b.copies)
      await nextPaint();
  }
  return fieldBuildFinish(b);
}
function buildCountChunked(unitCap, onProgress) {
  return drainBuild(fieldBuildStart("swarm", unitCap, true), onProgress);
}
function snapshot(f) {
  return JSON.parse(JSON.stringify({ units: f.units, turrets: f.turrets, scorches: f.scorches, rngS: f.rng.s, t: f.t }));
}
function restore(f, s) {
  const c = JSON.parse(JSON.stringify(s));
  f.units = c.units;
  f.turrets = c.turrets;
  f.scorches = c.scorches;
  f.rng.s = c.rngS;
  f.t = c.t;
  f.tracers = [];
  f.shells = [];
  f.flashes = [];
  f.blooms = [];
}
function step(f, dt, genFx = true) {
  f.t += dt;
  const t = f.t;
  const { units, rng } = f;
  const grid = new Map;
  const cell = (v) => Math.floor(v / 0.5);
  for (const u of units) {
    if (u.state === "dead")
      continue;
    const k = `${cell(u.x)},${cell(u.y)}`;
    const arr = grid.get(k);
    if (arr)
      arr.push(u);
    else
      grid.set(k, [u]);
  }
  const near = (u, r, foe) => {
    const out = [];
    const cx = cell(u.x), cy = cell(u.y);
    for (let gx = cx - 1;gx <= cx + 1; gx++)
      for (let gy = cy - 1;gy <= cy + 1; gy++) {
        const arr = grid.get(`${gx},${gy}`);
        if (!arr)
          continue;
        for (const v of arr) {
          if (v === u || v.state === "dead")
            continue;
          if (foe ? v.side === u.side : v.side !== u.side)
            continue;
          const d = Math.hypot(v.x - u.x, v.y - u.y);
          if (d <= r)
            out.push(v);
        }
      }
    return out;
  };
  const nearest = (u, r) => {
    let best = null, bd = Infinity;
    for (const v of near(u, r, true)) {
      const d = Math.hypot(v.x - u.x, v.y - u.y);
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  };
  for (const u of units) {
    if (u.state === "dead")
      continue;
    if (t < u.enterAtS) {
      u.state = "staging";
      continue;
    }
    const target = nearest(u, ENGAGE_R);
    if (target) {
      u.state = "engaged";
      u.heading = Math.atan2(target.y - u.y, target.x - u.x);
    } else {
      const dx = u.tx - u.x, dy = u.ty - u.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.004) {
        u.state = "advancing";
        const sp = (SPEED[u.kind] ?? 0.03) * dt;
        const mv = Math.min(sp, dist);
        u.x += dx / dist * mv;
        u.y += dy / dist * mv;
        u.heading = Math.atan2(dy, dx);
      } else {
        u.state = "holding";
        u.heading = u.side === "attacker" ? -Math.PI / 2 : Math.PI / 2;
      }
    }
    const covered = u.kind !== "warden" && near(u, 0.2, false).some((v) => v.kind === "warden");
    u.shieldMax = covered ? 0.5 : 0;
    u.shield01 = covered ? u.shieldMax * (0.6 + 0.4 * Math.sin(t * 1.7 + u.phase)) : 0;
    if (target && t >= FIRE_FROM_S && t >= u.nextFireS) {
      u.nextFireS = t + (FIRE_INTERVAL[u.kind] ?? 0.5) * (0.85 + rngNext(rng) * 0.3);
      if (u.kind === "thunder") {
        f.shells.push({ x1: u.x, y1: u.y, x2: target.x, y2: target.y, t: 0, dur: 0.12, target });
        if (genFx)
          f.flashes.push({ x: u.x, y: u.y, life: 0.09, maxLife: 0.09, big: true });
      } else {
        target.hp01 -= 0.01 + rngNext(rng) * 0.04;
        if (genFx) {
          f.tracers.push({
            x1: u.x,
            y1: u.y,
            x2: target.x,
            y2: target.y,
            kind: u.kind === "longeye" ? "beam" : "slug",
            color: u.kind === "longeye" ? "#7dd3fc" : "#ffd9a0",
            life: 0.09,
            maxLife: 0.09
          });
          f.flashes.push({ x: u.x, y: u.y, life: 0.06, maxLife: 0.06, big: false });
        }
        if (target.hp01 <= 0 && target.state !== "dead") {
          target.state = "dead";
          f.scorches.push({ x: target.x, y: target.y, r: 0.028 });
        }
      }
    }
  }
  for (const tr of f.turrets) {
    if (t < FIRE_FROM_S || t < tr.nextFireS)
      continue;
    let best = null, bd = Infinity;
    for (const u of units) {
      if (u.side === tr.side || u.state === "dead" || u.state === "staging")
        continue;
      const d = Math.hypot(u.x - tr.x, u.y - tr.y);
      if (d <= TURRET_RANGE && d < bd) {
        bd = d;
        best = u;
      }
    }
    if (best) {
      tr.nextFireS = t + TURRET_INTERVAL;
      best.hp01 -= 0.02;
      if (genFx) {
        f.tracers.push({ x1: tr.x, y1: tr.y, x2: best.x, y2: best.y, kind: "slug", color: "#ffd9a0", life: 0.09, maxLife: 0.09 });
        f.flashes.push({ x: tr.x, y: tr.y, life: 0.06, maxLife: 0.06, big: false });
      }
      if (best.hp01 <= 0 && best.state !== "dead") {
        best.state = "dead";
        f.scorches.push({ x: best.x, y: best.y, r: 0.028 });
      }
    } else {
      tr.nextFireS = t + 0.25;
    }
  }
  for (let i = f.shells.length - 1;i >= 0; i--) {
    const sh = f.shells[i];
    sh.t += dt / sh.dur;
    if (sh.t >= 1) {
      f.shells.splice(i, 1);
      const tgt = sh.target;
      if (tgt.state !== "dead") {
        tgt.hp01 -= 0.03 + rngNext(rng) * 0.04;
        if (tgt.hp01 <= 0) {
          tgt.state = "dead";
          f.scorches.push({ x: tgt.x, y: tgt.y, r: 0.028 });
        }
      }
      if (genFx)
        f.blooms.push({ x: sh.x2, y: sh.y2, life: 0.5, maxLife: 0.5 });
    }
  }
  const age = (arr) => {
    for (let i = arr.length - 1;i >= 0; i--) {
      arr[i].life -= dt;
      if (arr[i].life <= 0)
        arr.splice(i, 1);
    }
  };
  age(f.tracers);
  age(f.flashes);
  age(f.blooms);
}
function stepTo(f, tEnd, genFx = true) {
  const dt = 1 / 60;
  while (f.t < tEnd - 0.000000001)
    step(f, Math.min(dt, tEnd - f.t), genFx);
}
var POV_UNIT_H = {
  bulwark: 0.04,
  reaver: 0.037,
  longeye: 0.03,
  thunder: 0.056,
  warden: 0.05,
  dropship: 0.085,
  turret: 0.046
};
var SIDE_COLOR = { attacker: "#34d399", defender: "#ef4444" };
var P = (cam, wx, wy, wz = 0) => projectPoint(cam, VIEW_W, VIEW_H, wx, wy, wz);
function buildFrame(f, store) {
  const { cam } = f;
  const t = f.t;
  const tMs = t * 1000;
  const frame = { t, scorches: [], entities: [], tracers: [], shells: [], flashes: [], blooms: [] };
  for (const sc of f.scorches) {
    const e = groundEllipse(cam, VIEW_W, VIEW_H, sc.x, sc.y, sc.r);
    if (e)
      frame.scorches.push({ sx: e.sx, sy: e.sy, rx: e.rx, ry: e.ry });
  }
  const pushUnit = (u) => {
    if (u.state === "dead")
      return;
    const feet = P(cam, u.x, u.y, 0);
    if (!feet.visible || feet.depth > POV_MAX_DEPTH + 0.4)
      return;
    const race = u.side === "attacker" ? ATTACKER_RACE : DEFENDER_RACE;
    const viewerAngle = Math.atan2(cam.y - u.y, cam.x - u.x);
    const facing = facingFor(u.heading, viewerAngle, cam.heading);
    const resolved = resolveSprite(store.available, race, u.kind, facing.dir);
    const img = resolved ? store.img(resolved.key) : null;
    const flip = !!resolved && resolved.dir === "side" && facing.flip;
    const kindH = POV_UNIT_H[u.kind] ?? 0.04;
    const sprH = kindH * feet.scale;
    const aspect = img && img.naturalWidth > 0 ? img.naturalWidth / img.naturalHeight : 1;
    const sprW = sprH * aspect;
    const staging = u.state === "staging";
    const footR = 0.03 * (u.kind === "thunder" ? 1.5 : 1);
    const ge = groundEllipse(cam, VIEW_W, VIEW_H, u.x, u.y, footR);
    const ent = { depth: feet.depth, shadow: ge ? { sx: ge.sx, sy: ge.sy, rx: ge.rx, ry: ge.ry } : null, sprite: null, glyph: null, dome: null, ring: null, bars: [] };
    const topY = feet.sy - sprH;
    if (img) {
      ent.sprite = { key: resolved.key, sx: feet.sx, topY, w: sprW, h: sprH, flip, alpha: staging ? 0.35 : 1 };
    } else {
      ent.glyph = { sx: feet.sx, sy: feet.sy - sprH * 0.4, r: Math.max(3, sprH * 0.32), color: SIDE_COLOR[u.side] };
    }
    if (staging) {
      if (ge)
        ent.ring = { sx: ge.sx, sy: ge.sy, rx: ge.rx + 2, ry: ge.ry + 2, color: SIDE_COLOR[u.side], width: 1.5, alpha: 0.8, dashed: true };
      frame.entities.push(ent);
      return;
    }
    const { shield01: sh01, shieldMax: shMax } = u;
    if (sh01 > 0.01 && shMax > 0) {
      const flick = 0.55 + 0.45 * Math.sin(tMs / 1000 * 6 + u.x * 40 + u.y * 30);
      const frac = sh01 / shMax;
      ent.dome = {
        cx: feet.sx,
        cy: feet.sy - sprH * 0.45,
        r: Math.max(sprW, sprH) * 0.78,
        fillAlpha: (0.22 + 0.5 * frac) * flick,
        strokeAlpha: (0.32 + 0.45 * frac) * flick
      };
    }
    if (ge) {
      ent.ring = {
        sx: ge.sx,
        sy: ge.sy,
        rx: ge.rx + 3,
        ry: ge.ry + 2,
        color: SIDE_COLOR[u.side],
        width: Math.max(1.2, sprH * 0.02),
        alpha: u.state === "engaged" ? 0.7 + 0.3 * Math.sin(tMs / 130) : 0.9,
        dashed: false
      };
    }
    if (u.hp01 < 1 || sh01 > 0.01) {
      const bw = Math.max(14, sprW * 0.9);
      const bx = feet.sx - bw / 2;
      let by = topY - 6;
      const bar = (frac, color) => {
        ent.bars.push({ x: bx, y: by, w: bw, frac: Math.max(0, Math.min(1, frac)), color });
        by -= 4;
      };
      bar(u.hp01 / 0.5, "#f87171");
      bar((u.hp01 - 0.5) / 0.5, "#fbbf24");
      if (shMax > 0)
        bar(sh01 / shMax, "#38bdf8");
    }
    frame.entities.push(ent);
  };
  for (const u of f.units)
    pushUnit(u);
  for (const tr of f.turrets) {
    const feet = P(cam, tr.x, tr.y, 0);
    if (!feet.visible || feet.depth > POV_MAX_DEPTH + 0.4)
      continue;
    const key = TURRET_KIND_KEY(tr.kind);
    const img = store.img(key);
    const sprH = POV_UNIT_H.turret * feet.scale * 1.35;
    const sprW = sprH * (img && img.naturalWidth > 0 ? img.naturalWidth / img.naturalHeight : 1);
    const ge = groundEllipse(cam, VIEW_W, VIEW_H, tr.x, tr.y, 0.036);
    const ent = { depth: feet.depth, shadow: ge ? { sx: ge.sx, sy: ge.sy, rx: ge.rx, ry: ge.ry } : null, sprite: null, glyph: null, dome: null, ring: null, bars: [] };
    if (img)
      ent.sprite = { key, sx: feet.sx, topY: feet.sy - sprH, w: sprW, h: sprH, flip: false, alpha: 1 };
    else
      ent.glyph = { sx: feet.sx, sy: feet.sy - sprH / 2, r: sprH * 0.4, color: "#3f3f46" };
    frame.entities.push(ent);
  }
  frame.entities.sort((a, b) => b.depth - a.depth);
  for (const tr of f.tracers) {
    const a = P(cam, tr.x1, tr.y1, 0.012), b = P(cam, tr.x2, tr.y2, 0.012);
    const mid = P(cam, (tr.x1 + tr.x2) / 2, (tr.y1 + tr.y2) / 2, 0.012);
    if (!a.visible || !b.visible)
      continue;
    frame.tracers.push({
      x1: a.sx,
      y1: a.sy,
      x2: b.sx,
      y2: b.sy,
      kind: tr.kind,
      color: tr.color,
      alpha: Math.max(0, Math.min(1, tr.life / tr.maxLife)),
      lwF: mid.visible ? Math.max(0.4, 0.35 / Math.max(0.12, mid.depth)) : 1
    });
  }
  for (const sh of f.shells) {
    const gx = sh.x1 + (sh.x2 - sh.x1) * sh.t, gy = sh.y1 + (sh.y2 - sh.y1) * sh.t;
    const wz = Math.sin(Math.PI * sh.t) * 0.55 * 0.1;
    const p = P(cam, gx, gy, wz);
    if (!p.visible)
      continue;
    frame.shells.push({ sx: p.sx, sy: p.sy, r: Math.max(1.6, 0.006 * p.scale), alpha: 0.9 });
  }
  for (const fl of f.flashes) {
    const p = P(cam, fl.x, fl.y, 0.014);
    if (!p.visible)
      continue;
    const rr = Math.max(2, (fl.big ? 0.012 : 0.006) * p.scale);
    frame.flashes.push({ sx: p.sx, sy: p.sy, r: rr, alpha: 0.95 * Math.max(0, fl.life / fl.maxLife) });
  }
  for (const bl of f.blooms) {
    const p = P(cam, bl.x, bl.y, 0.02);
    if (!p.visible)
      continue;
    frame.blooms.push({ sx: p.sx, sy: p.sy, r: Math.max(2, 0.014 * p.scale), alpha: 0.8 * Math.max(0, bl.life / bl.maxLife) });
  }
  return frame;
}
function bakeBackground(f) {
  const cam = f.cam;
  const w = VIEW_W, h = VIEW_H;
  const bg = document.createElement("canvas");
  bg.width = w;
  bg.height = h;
  const c = bg.getContext("2d");
  const hz = horizonY(cam, h);
  const focal = h / 2 / Math.tan(cam.vfov / 2);
  const sky = c.createLinearGradient(0, 0, 0, Math.max(1, hz));
  sky.addColorStop(0, "#5f7d95");
  sky.addColorStop(0.7, "#9db0ab");
  sky.addColorStop(1, "#d8c9a3");
  c.fillStyle = sky;
  c.fillRect(0, 0, w, Math.max(0, hz + 1));
  const glowOff = Math.max(-w * 0.4, Math.min(w * 1.4, w / 2 + focal * Math.tan(-0.55 - cam.heading)));
  const glow = c.createRadialGradient(glowOff, hz, 0, glowOff, hz, w * 0.55);
  glow.addColorStop(0, "rgba(255,138,60,0.16)");
  glow.addColorStop(1, "rgba(255,138,60,0)");
  c.fillStyle = glow;
  c.fillRect(0, 0, w, Math.max(0, hz + 2));
  const ridge = (seedBase, amp, col, par) => {
    c.save();
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(-4, hz + 1);
    const steps = 28;
    for (let i = 0;i <= steps; i++) {
      const fxr = i / steps;
      const idx = Math.floor(fxr * 64 + cam.heading * par * 20);
      const n = mulberry32(seedBase + (idx % 64 + 64) % 64 * 131)();
      const n2 = mulberry32(seedBase + ((idx + 1) % 64 + 64) % 64 * 131)();
      c.lineTo(fxr * (w + 8) - 4, hz - 2 - (n + n2) / 2 * amp);
    }
    c.lineTo(w + 4, hz + 1);
    c.closePath();
    c.fill();
    c.restore();
  };
  ridge(777, h * 0.028, "rgba(206,196,168,0.55)", 0.6);
  ridge(424, h * 0.05, "rgba(74,66,52,0.8)", 1.4);
  const gGrad = c.createLinearGradient(0, hz, 0, h);
  gGrad.addColorStop(0, "#8a7a5c");
  gGrad.addColorStop(1, "#4c4130");
  c.fillStyle = gGrad;
  c.fillRect(0, hz, w, h - hz);
  const srnd = mulberry32(f.scene.seed ^ 39447);
  for (let i = 0;i < 5200; i++) {
    const wx = -0.6 + srnd() * (WORLD_W + 1.2);
    const wy = -0.6 + srnd() * (WORLD_H + 1.2);
    const p = projectPoint(cam, w, h, wx, wy, 0);
    if (!p.visible || p.depth > POV_MAX_DEPTH)
      continue;
    const tone = srnd();
    c.fillStyle = tone < 0.5 ? "rgba(60,50,36,0.25)" : "rgba(214,192,150,0.20)";
    const r = Math.max(0.8, 0.008 * p.scale * (0.5 + srnd()));
    c.beginPath();
    c.ellipse(p.sx, p.sy, r, r * 0.45, 0, 0, Math.PI * 2);
    c.fill();
  }
  const shGrad = c.createLinearGradient(0, h * 0.72, 0, h);
  shGrad.addColorStop(0, "rgba(0,0,0,0)");
  shGrad.addColorStop(1, "rgba(0,0,0,0.30)");
  c.fillStyle = shGrad;
  c.fillRect(0, h * 0.72, w, h * 0.28);
  for (let fi = 0;fi < f.scene.terrain.length; fi++) {
    const feat = f.scene.terrain[fi];
    const e = groundEllipse(cam, w, h, feat.x, feat.y, feat.r);
    if (!e)
      continue;
    const p = projectPoint(cam, w, h, feat.x, feat.y, 0);
    const lw = Math.max(1, 1.8 * (p.scale / 320));
    c.save();
    if (feat.kind === "ridge") {
      c.strokeStyle = "rgba(217,180,120,0.55)";
      c.lineWidth = lw;
      c.setLineDash([7, 5]);
      c.beginPath();
      c.ellipse(e.sx, e.sy, e.rx, e.ry, 0, 0, Math.PI * 2);
      c.stroke();
      c.setLineDash([]);
      c.globalAlpha = 0.55;
      c.beginPath();
      c.ellipse(e.sx, e.sy, e.rx * 0.62, e.ry * 0.62, 0, 0, Math.PI * 2);
      c.stroke();
    } else if (feat.kind === "rocks") {
      c.fillStyle = "rgba(148,163,184,0.55)";
      const r2 = mulberry32((f.scene.seed ^ 20907 + fi * 7997) >>> 0);
      for (let d = 0;d < 7; d++) {
        const a = r2() * Math.PI * 2, rr = r2() * 0.8;
        const dr = Math.max(1.2, e.rx * (0.06 + r2() * 0.1));
        c.beginPath();
        c.ellipse(e.sx + Math.cos(a) * e.rx * rr, e.sy + Math.sin(a) * e.ry * rr, dr, dr * 0.7, 0, 0, Math.PI * 2);
        c.fill();
      }
    } else {
      c.strokeStyle = "rgba(113,113,122,0.6)";
      c.lineWidth = lw;
      c.beginPath();
      c.ellipse(e.sx, e.sy, e.rx, e.ry, 0, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.ellipse(e.sx, e.sy, e.rx * 0.62, e.ry * 0.62, 0, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
  }
  return bg;
}
// vendor/spryte-dist/draw.js
init_color();
init_copies();

// vendor/spryte-dist/layer.js
class Layer {
  items;
  releases = [];
  constructor(items) {
    this.items = items;
  }
  get size() {
    return this.items.length;
  }
  onDispose(release) {
    this.releases.push(release);
  }
  dispose() {
    for (const release of this.releases.splice(0))
      release();
  }
}

// vendor/spryte-dist/linear.js
var linearContexts = new WeakSet;
var dataSources = new WeakSet;
function asData(source, options) {
  dataSources.add(source);
  if (options?.premultiply === false)
    straightSources.add(source);
  return source;
}
var straightSources = new WeakSet;
var isStraight = (source) => straightSources.has(source);
var DATA_MARK = Symbol.for("spryte.data");
var isData = (source) => dataSources.has(source) || source[DATA_MARK] === true;
function prelude(linear) {
  return `${linear ? `#define SPRYTE_LINEAR 1
` : ""}highp vec3 spryte_toLinear(highp vec3 c) {
#ifdef SPRYTE_LINEAR
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
#else
  return c;
#endif
}
`;
}
function byteToLinear(b) {
  const c = b / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

// vendor/spryte-dist/shader.js
class Shader {
  source;
  uniforms = new Map;
  textures = new Map;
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
    } else {
      this.uniforms.delete(name);
      this.textures.set(name, { source: value, smooth: options?.smooth === true });
    }
    return this;
  }
}
function sameValue(prev, next) {
  if (typeof prev === "number")
    return prev === next;
  if (prev === undefined || prev === next || !(Array.isArray(next) || next instanceof Float32Array))
    return false;
  if (prev.length !== next.length)
    return false;
  for (let i = 0;i < prev.length; i++)
    if (prev[i] !== next[i])
      return false;
  return true;
}

// vendor/spryte-dist/draw.js
var WHITE = 4294967295;
function spriteOptions(o = {}) {
  return {
    origin: o.origin,
    scaleX: o.scaleX,
    scaleY: o.scaleY,
    rotation: o.rotation,
    flipX: o.flipX,
    flipY: o.flipY,
    alpha: o.alpha,
    tint: o.tint,
    flash: o.flash,
    smooth: o.smooth,
    user: o.user,
    user2: o.user2
  };
}
var NO_OPTIONS = spriteOptions();
var NO_EACH = Object.freeze({});

class Draw {
  backend;
  smooth;
  warnedDetached = false;
  warnedMixed = false;
  alpha = 1;
  font = "16px sans-serif";
  quads = 0;
  stack = [];
  depth = 0;
  m = [1, 0, 0, 1, 0, 0];
  mver = 0;
  frames = new WeakMap;
  rec;
  lastImage = null;
  lastFrame;
  clips = [];
  shader = null;
  target = null;
  viewW = 1;
  viewH = 1;
  destW = 1;
  destH = 1;
  tmp = [1, 0, 0, 1, 0, 0];
  textCache = new TextCache;
  circleTextures = [];
  backingW = 0;
  backingH = 0;
  constructor(backend, smooth) {
    this.backend = backend;
    this.smooth = smooth;
  }
  get kind() {
    return this.backend.kind;
  }
  get compressedFormats() {
    return this.backend.compressedFormats ?? new Set;
  }
  get drawCalls() {
    return this.backend.drawCalls ?? this.quads;
  }
  ready = Promise.resolve();
  get raw() {
    return this.backend.raw;
  }
  push() {
    let slot = this.stack[this.depth];
    if (!slot) {
      slot = [1, 0, 0, 1, 0, 0];
      this.stack[this.depth] = slot;
    }
    copy(this.m, slot);
    this.depth++;
  }
  pop() {
    if (this.depth === 0)
      throw new Error("draw.pop() without a matching push()");
    this.depth--;
    copy(this.stack[this.depth], this.m);
    this.mver++;
  }
  translate(x, y) {
    const m = this.m;
    m[4] += m[0] * x + m[2] * y;
    m[5] += m[1] * x + m[3] * y;
    this.mver++;
  }
  transform(a, b, c, d, e, f) {
    const m = this.m;
    const [m0, m1, m2, m3] = m;
    m[4] += m0 * e + m2 * f;
    m[5] += m1 * e + m3 * f;
    m[0] = m0 * a + m2 * b;
    m[1] = m1 * a + m3 * b;
    m[2] = m0 * c + m2 * d;
    m[3] = m1 * c + m3 * d;
    this.mver++;
  }
  scale(x, y = x) {
    const m = this.m;
    m[0] *= x;
    m[1] *= x;
    m[2] *= y;
    m[3] *= y;
    this.mver++;
  }
  rotate(radians) {
    const c = Math.cos(radians);
    const s = Math.sin(radians);
    const [a, b, cc, d] = this.m;
    this.m[0] = a * c + cc * s;
    this.m[1] = b * c + d * s;
    this.m[2] = cc * c - a * s;
    this.m[3] = d * c - b * s;
    this.mver++;
  }
  clip(x, y, w, h, fn) {
    const m = this.m;
    const s = this.renderScale;
    let x0 = Number.POSITIVE_INFINITY;
    let y0 = Number.POSITIVE_INFINITY;
    let x1 = Number.NEGATIVE_INFINITY;
    let y1 = Number.NEGATIVE_INFINITY;
    for (const [px, py] of [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h]
    ]) {
      const sx = (m[0] * px + m[2] * py + m[4]) * s;
      const sy = (m[1] * px + m[3] * py + m[5]) * s;
      x0 = Math.min(x0, sx);
      y0 = Math.min(y0, sy);
      x1 = Math.max(x1, sx);
      y1 = Math.max(y1, sy);
    }
    let rect = {
      x: Math.round(x0),
      y: Math.round(y0),
      w: Math.max(0, Math.round(x1) - Math.round(x0)),
      h: Math.max(0, Math.round(y1) - Math.round(y0))
    };
    const outer = this.clips.at(-1);
    if (outer)
      rect = intersect(rect, outer);
    this.clips.push(rect);
    this.backend.setClip(rect);
    try {
      fn();
    } finally {
      this.clips.pop();
      this.backend.setClip(this.clips.at(-1) ?? null);
    }
  }
  withCamera(camera, fn) {
    this.push();
    const [a, b, c, d, e, f] = camera.view();
    const m = this.m;
    const [ma, mb, mc, md, me, mf] = m;
    m[0] = ma * a + mc * b;
    m[1] = mb * a + md * b;
    m[2] = ma * c + mc * d;
    m[3] = mb * c + md * d;
    m[4] = ma * e + mc * f + me;
    m[5] = mb * e + md * f + mf;
    this.mver++;
    try {
      fn();
    } finally {
      this.pop();
    }
  }
  blend(mode) {
    this.blendMode = mode;
    this.backend.setBlend(mode);
  }
  rect(x, y, w, h, color) {
    this.local(x, y, w, h);
    this.quads++;
    this.backend.quad(this.tmp, null, 0, 0, 1, 1, this.withAlpha(toRGBA(color), 1), 0, false);
  }
  circle(x, y, radius, color) {
    this.local(x - radius, y - radius, radius * 2, radius * 2);
    const m = this.m;
    const device = radius * Math.hypot(m[0], m[1]) * (this.backingW ? this.backingW / this.viewW : 1);
    const size = device <= 40 ? 64 : device <= 160 ? 256 : 1024;
    this.quads++;
    this.backend.quad(this.tmp, this.circleTexture(size), 0, 0, size, size, this.withAlpha(toRGBA(color), 1), 0, true);
  }
  line(x1, y1, x2, y2, width, color) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len === 0)
      return;
    this.push();
    this.translate(x1, y1);
    this.rotate(Math.atan2(dy, dx));
    this.rect(0, -width / 2, len, width, color);
    this.pop();
  }
  record(fn) {
    if (this.rec)
      throw new Error("spryte: draw.record() can't be called inside another record()");
    const items = [];
    const backend = this.backend;
    const alpha = this.alpha;
    const depth = this.depth;
    this.push();
    const m = this.m;
    m[0] = 1;
    m[1] = 0;
    m[2] = 0;
    m[3] = 1;
    m[4] = 0;
    m[5] = 0;
    this.mver++;
    this.alpha = 1;
    this.backend = recording(backend);
    this.rec = items;
    try {
      fn(this);
    } finally {
      this.rec = undefined;
      this.backend = backend;
      this.alpha = alpha;
      while (this.depth > depth + 1)
        this.pop();
      this.pop();
    }
    return new Layer(items);
  }
  replay(layer) {
    if (this.rec)
      throw new Error("spryte: draw.replay() can't be recorded; record the sprites themselves");
    if (layer.size === 0)
      return;
    if (this.alpha === 1 && !this.shader && this.backend.replay?.(layer, this.m)) {
      this.quads += layer.size;
      return;
    }
    for (const it of layer.items) {
      const m = it.m;
      const moved = m[0] !== 1 || m[1] !== 0 || m[2] !== 0 || m[3] !== 1 || m[4] !== 0 || m[5] !== 0;
      if (moved) {
        this.push();
        this.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
      }
      this.sprite(it.frame, it.x, it.y, it.o);
      if (moved)
        this.pop();
    }
  }
  sprite(frame, x, y, o = NO_OPTIONS) {
    const b = this.backend;
    if (b.sprite && !this.rec) {
      this.quads++;
      b.sprite(this.mver, this.m, this.frameOf(frame), x, y, o, this.spriteColor(o), o.smooth ?? this.smooth);
      return;
    }
    this.spriteSlow(frame, x, y, o);
  }
  spriteSlow(frame, x, y, o) {
    if (this.rec) {
      const smooth = o.smooth ?? this.smooth;
      const m = this.m;
      this.rec.push({
        frame: this.frameOf(frame),
        x,
        y,
        o: { ...o, smooth },
        m: [m[0], m[1], m[2], m[3], m[4], m[5]],
        color: this.spriteColor(o)
      });
      return;
    }
    const f = this.place(frame, x, y, o);
    const t = this.tmp;
    const smooth = o.smooth ?? this.smooth;
    if (!smooth && t[1] === 0 && t[2] === 0) {
      t[4] = pixel(t[4]);
      t[5] = pixel(t[5]);
    }
    this.quads++;
    this.backend.quad(t, f.image, f.x, f.y, f.w, f.h, this.spriteColor(o), o.flash ?? 0, smooth);
  }
  sprites(frame, positions, count = positions.length >> 1, o = NO_OPTIONS, each) {
    const stride = each?.stride;
    if (stride) {
      if (!(positions instanceof Float32Array))
        throw new TypeError("draw.sprites: with each.stride, positions must be a Float32Array");
      const e = each;
      let last = (e.position ?? 0) + 1;
      for (const field of [e.scale, e.rotation, e.color, e.frame, e.user, e.user2])
        if (typeof field === "number")
          last = Math.max(last, field);
      count = Math.min(Math.floor(count) || 0, Math.floor((positions.length - last - 1) / stride) + 1);
    } else
      count = Math.min(Math.floor(count) || 0, positions.length >> 1);
    if (each && !stride) {
      for (const field of [each.scale, each.rotation, each.color, each.frame, each.user, each.user2]) {
        if (typeof field === "number")
          throw new TypeError("draw.sprites: offsets in each need each.stride");
        if (field !== undefined)
          count = Math.min(count, field.length);
      }
    }
    if (count <= 0) {
      this.warnIfDetached(positions, each);
      return;
    }
    if (stride || this.shader || each && (each.scale || each.rotation || each.color || each.frame || each.user || each.user2)) {
      this.spritesEach(frame, positions, count, o, each ?? NO_EACH);
      return;
    }
    const f = this.place(Array.isArray(frame) ? frame[0] : frame, 0, 0, o);
    const t = this.tmp;
    const smooth = o.smooth ?? this.smooth;
    const snap = !smooth && t[1] === 0 && t[2] === 0;
    this.quads += count;
    this.backend.quads(t, this.m, positions, count, f.image, f.x, f.y, f.w, f.h, this.spriteColor(o), o.flash ?? 0, smooth, snap);
  }
  warnIfDetached(positions, each) {
    if (this.warnedDetached)
      return;
    if (!isDetached(positions) && !(each && (isDetached(each.scale) || isDetached(each.rotation) || isDetached(each.color) || isDetached(each.frame) || isDetached(each.user) || isDetached(each.user2))))
      return;
    this.warnedDetached = true;
    console.warn("spryte: draw.sprites got a detached array, so nothing drew. If it views wasm memory, recreate the view after the memory grows");
  }
  spritesEach(frame, positions, count, o, each) {
    let frames;
    let f;
    let mixed = false;
    if (Array.isArray(frame)) {
      const all = frame;
      f = all[0];
      if (!f)
        return;
      if (each.frame !== undefined) {
        frames = all;
        for (let i = 1;i < all.length && !mixed; i++)
          mixed = all[i].image !== f.image;
        if (mixed && !this.warnedMixed && typeof import.meta.env !== "undefined" && import.meta.env.DEV === true) {
          this.warnedMixed = true;
          console.warn("spryte: draw.sprites got frames from more than one image, so each copy draws as its own quad instead of one instanced call. Put the frames on one atlas to keep it one call");
        }
      }
    } else {
      const one = frame;
      f = one === this.lastImage && this.lastFrame ? this.lastFrame : ("image" in one) ? one : this.wholeImage(one);
    }
    const origin = o.origin;
    const rotation = o.rotation ?? 0;
    const smooth = o.smooth ?? this.smooth;
    const m = this.m;
    this.quads += count;
    this.backend.copies({
      m,
      positions,
      count,
      frame: f,
      originX: origin ? origin[0] : 0.5,
      originY: origin ? origin[1] : 0.5,
      frames,
      mixed,
      scaleX: (o.scaleX ?? 1) * (o.flipX ? -1 : 1),
      scaleY: (o.scaleY ?? 1) * (o.flipY ? -1 : 1),
      rotation,
      color: this.spriteColor(o),
      flash: o.flash ?? 0,
      smooth,
      snap: !smooth && m[1] === 0 && m[2] === 0,
      each,
      stride: each.stride || 2,
      offset: each.stride ? each.position ?? 0 : 0,
      bits: typeof each.color === "number" ? new Uint32Array(positions.buffer, positions.byteOffset) : undefined
    });
  }
  place(frame, x, y, o) {
    const f = this.frameOf(frame);
    const origin = o.origin;
    placeAt(this.m, f.w, f.h, x, y, origin ? origin[0] : 0.5, origin ? origin[1] : 0.5, (o.scaleX ?? 1) * (o.flipX ? -1 : 1), (o.scaleY ?? 1) * (o.flipY ? -1 : 1), o.rotation ?? 0, this.tmp);
    return f;
  }
  frameOf(frame) {
    return frame === this.lastImage && this.lastFrame ? this.lastFrame : ("image" in frame) ? frame : this.wholeImage(frame);
  }
  spriteColor(o) {
    const tint = o.tint === undefined ? WHITE : toRGBA(o.tint);
    const alpha = o.alpha ?? 1;
    return alpha === 1 && this.alpha === 1 ? tint : this.withAlpha(tint, alpha);
  }
  text(text, x, y, o = {}) {
    if (!text)
      return;
    const font = o.font ?? this.defaultFont();
    if (typeof font !== "string") {
      this.bitmapText(text, x, y, font, o);
      return;
    }
    const entry = this.textCache.get(text, font, this.renderScale, this.backend);
    const ax = o.align === "center" ? 0.5 : o.align === "right" ? 1 : 0;
    const ay = o.baseline === "middle" ? 0.5 : o.baseline === "bottom" ? 1 : 0;
    this.local(x - ax * entry.w, y - ay * entry.h, entry.w, entry.h);
    const color = this.withAlpha(toRGBA(o.color ?? "#ffffff"), o.alpha ?? 1);
    this.quads++;
    this.backend.quad(this.tmp, entry.src, entry.sx, entry.sy, entry.sw, entry.sh, color, 0, true);
  }
  measure(text, font = this.defaultFont()) {
    if (!text)
      return { w: 0, h: 0 };
    if (typeof font !== "string")
      return font.measure(text);
    const entry = this.textCache.get(text, font, this.renderScale, this.backend);
    return { w: entry.w, h: entry.h };
  }
  bitmapText(text, x, y, font, o) {
    const size = font.measure(text);
    const ay = o.baseline === "middle" ? 0.5 : o.baseline === "bottom" ? 1 : 0;
    const color = this.withAlpha(toRGBA(o.color ?? "#ffffff"), o.alpha ?? 1);
    let ly = Math.round(y - ay * size.h);
    for (const line of text.split(`
`)) {
      const w = font.lineWidth(line);
      let lx = Math.round(x - (o.align === "center" ? Math.floor(w / 2) : o.align === "right" ? w : 0));
      for (const ch of line) {
        const g = font.glyph(ch);
        if (!g)
          continue;
        const f = g.frame;
        this.local(lx, ly, f.w, f.h);
        if (this.tmp[1] === 0 && this.tmp[2] === 0) {
          this.tmp[4] = pixel(this.tmp[4]);
          this.tmp[5] = pixel(this.tmp[5]);
        }
        this.quads++;
        this.backend.quad(this.tmp, f.image, f.x, f.y, f.w, f.h, color, 0, false);
        lx += g.advance + font.spacing;
      }
      ly += font.lineHeight;
    }
  }
  createTarget(width, height, options = {}) {
    const want = options.format ?? "rgba8";
    const format = want === "rgba8" || this.backend.supportsTarget?.(want) ? want : "rgba8";
    const target = new RenderTarget(width, height, format);
    return options.data ? asData(target) : target;
  }
  supportsTarget(format) {
    return format === "rgba8" || (this.backend.supportsTarget?.(format) ?? false);
  }
  into(target, fn, clear = 0) {
    const outer = this.target;
    const outerW = this.destW;
    const outerH = this.destH;
    const outerScale = this.renderScale;
    const outerAlpha = this.alpha;
    const outerClips = this.clips.splice(0);
    const depth = this.depth;
    this.push();
    try {
      if (outerClips.length)
        this.backend.setClip(null);
      copy(IDENTITY, this.m);
      this.mver++;
      this.alpha = 1;
      this.renderScale = 1;
      this.target = target;
      this.destW = target.width;
      this.destH = target.height;
      this.backend.setTarget(target, clear === null ? null : toRGBA(clear), target.width, target.height);
      fn();
    } finally {
      if (this.clips.length) {
        this.clips.length = 0;
        this.backend.setClip(null);
      }
      this.target = outer;
      this.destW = outerW;
      this.destH = outerH;
      this.backend.setTarget(outer, null, outerW, outerH);
      this.clips.push(...outerClips);
      const clip = outerClips.at(-1);
      if (clip)
        this.backend.setClip(clip);
      this.depth = depth + 1;
      this.pop();
      this.alpha = outerAlpha;
      this.renderScale = outerScale;
    }
  }
  createShader(source) {
    return new Shader(source);
  }
  withShader(shader, fn) {
    const outer = this.shader;
    this.backend.setShader(shader);
    this.shader = shader;
    try {
      fn();
    } finally {
      this.shader = outer;
      this.backend.setShader(outer);
    }
  }
  disposeTarget(target) {
    this.backend.disposeTarget(target);
  }
  get contextLost() {
    return this.backend.contextLost ?? false;
  }
  invalidate(src) {
    this.backend.invalidate(src);
    this.frames.delete(src);
    if (this.lastImage === src)
      this.lastImage = null;
  }
  renderScale = 1;
  begin(clear, width, height, scale) {
    this.textCache.frame++;
    this.renderScale = scale;
    this.viewW = width;
    this.viewH = height;
    this.destW = width;
    this.destH = height;
    this.target = null;
    this.shader = null;
    this.quads = 0;
    this.depth = 0;
    this.clips.length = 0;
    copy(IDENTITY, this.m);
    this.mver++;
    this.alpha = 1;
    this.maskDepth = 0;
    this.blend("normal");
    this.backend.begin(clear === null ? null : toRGBA(clear), width, height, scale);
  }
  reset() {
    this.depth = 0;
    if (this.clips.length) {
      this.clips.length = 0;
      this.backend.setClip(null);
    }
    copy(IDENTITY, this.m);
    this.mver++;
    this.alpha = 1;
    this.blend("normal");
  }
  end() {
    this.backend.end();
  }
  dispose() {
    this.backend.dispose();
    this.backend = disposed(this.backend);
    this.isDisposed = true;
  }
  isDisposed = false;
  resize(w, h) {
    this.backingW = w;
    this.backingH = h;
    this.backend.resize(w, h);
  }
  setBackend(backend) {
    if (this.isDisposed) {
      backend.dispose();
      return;
    }
    this.backend.dispose();
    this.backend = backend;
    if (this.backingW)
      backend.resize(this.backingW, this.backingH);
  }
  blendMode = "normal";
  maskDepth = 0;
  local(x, y, w, h) {
    const m = this.m;
    const t = this.tmp;
    t[0] = m[0] * w;
    t[1] = m[1] * w;
    t[2] = m[2] * h;
    t[3] = m[3] * h;
    t[4] = m[0] * x + m[2] * y + m[4];
    t[5] = m[1] * x + m[3] * y + m[5];
  }
  wholeImage(image) {
    if (image === this.lastImage && this.lastFrame)
      return this.lastFrame;
    let f = this.frames.get(image);
    if (!f) {
      f = wholeImage(image);
      if (f.w === 0 || f.h === 0)
        return f;
      this.frames.set(image, f);
    }
    this.lastImage = image;
    this.lastFrame = f;
    return f;
  }
  defaultFont() {
    return typeof this.font === "function" ? this.font() : this.font;
  }
  withAlpha(rgba, alpha) {
    const a = Math.round((rgba & 255) * alpha * this.alpha);
    return (rgba & 4294967040 | Math.max(0, Math.min(255, a))) >>> 0;
  }
  circleTexture(size) {
    const slot = size === 64 ? 0 : size === 256 ? 1 : 2;
    let c = this.circleTextures[slot];
    if (!c) {
      c = makeCanvas(size, size);
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2 - 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      this.circleTextures[slot] = c;
    }
    return c;
  }
}
var IDENTITY = [1, 0, 0, 1, 0, 0];
function isDetached(array) {
  return array?.buffer?.detached === true;
}
function recording(was) {
  const fail = () => {
    throw new Error("spryte: only draw.sprite can be recorded into a layer (with push, translate and pop)");
  };
  return {
    kind: was.kind,
    raw: was.raw,
    begin: fail,
    quad: fail,
    path: fail,
    mesh: fail,
    quads: fail,
    copies: fail,
    setBlend: fail,
    setClip: fail,
    setTarget: fail,
    setShader: fail,
    disposeTarget: fail,
    end: fail,
    resize: () => {},
    invalidate: () => {},
    dispose: () => {}
  };
}
function disposed(was) {
  const fail = () => {
    throw new Error("spryte: this renderer was disposed; create a new one with createRenderer()");
  };
  return {
    kind: was.kind,
    raw: was.raw,
    begin: fail,
    quad: fail,
    path: fail,
    mesh: fail,
    quads: fail,
    copies: fail,
    setBlend: fail,
    setClip: fail,
    setTarget: fail,
    setShader: fail,
    disposeTarget: () => {},
    end: fail,
    resize: () => {},
    invalidate: () => {},
    dispose: () => {}
  };
}
function intersect(a, b) {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  return { x, y, w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x), h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y) };
}
function copy(from, to) {
  to[0] = from[0];
  to[1] = from[1];
  to[2] = from[2];
  to[3] = from[3];
  to[4] = from[4];
  to[5] = from[5];
}
function wholeImage(image) {
  const w = "naturalWidth" in image ? image.naturalWidth : image.width;
  const h = "naturalHeight" in image ? image.naturalHeight : image.height;
  return { image, x: 0, y: 0, w, h };
}
function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== "undefined")
    return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
var PAGE = 1024;

class TextCache {
  entries = new Map;
  pages = [];
  clock = 0;
  frame = 0;
  limit = 256;
  measureCtx = null;
  scratch = null;
  get(text, font, scale, backend) {
    const key = `${scale}|${font}|${text}`;
    const hit = this.entries.get(key);
    if (hit) {
      hit.used = ++this.clock;
      hit.frame = this.frame;
      if (hit.page)
        hit.page.frame = this.frame;
      return hit;
    }
    if (!this.measureCtx) {
      this.measureCtx = makeCanvas(1, 1).getContext("2d");
      if (!this.measureCtx)
        throw new Error("draw.text needs a 2D canvas for rasterising text");
    }
    this.measureCtx.font = font;
    const metrics = this.measureCtx.measureText(text);
    const ascent = metrics.fontBoundingBoxAscent ?? metrics.actualBoundingBoxAscent;
    const descent = metrics.fontBoundingBoxDescent ?? metrics.actualBoundingBoxDescent;
    const w = Math.ceil(metrics.width) + 2;
    const h = Math.ceil(ascent + descent) + 2;
    const pw = Math.ceil(w * scale);
    const ph = Math.ceil(h * scale);
    const draw = (ctx) => {
      ctx.scale(scale, scale);
      ctx.font = font;
      ctx.fillStyle = "#fff";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(text, 1, 1 + ascent);
    };
    const entry = backend.update && pw + 2 <= PAGE && ph + 2 <= PAGE / 8 ? this.pack(key, pw, ph, w, h, draw, backend) : this.own(pw, ph, w, h, draw, backend);
    this.entries.set(key, entry);
    return entry;
  }
  pack(key, pw, ph, w, h, draw, backend) {
    const page = this.room(pw, ph);
    const sx = page.x + 1;
    const sy = page.shelfY + 1;
    page.x += pw + 2;
    page.keys.push(key);
    page.frame = this.frame;
    if (!this.scratch || this.scratch.width < pw || this.scratch.height < ph)
      this.scratch = makeCanvas(Math.max(pw, 256), Math.max(ph, 64));
    const sc = this.scratch.getContext("2d");
    if (sc) {
      sc.setTransform(1, 0, 0, 1, 0, 0);
      sc.clearRect(0, 0, this.scratch.width, this.scratch.height);
      draw(sc);
      page.ctx.clearRect(sx, sy, pw, ph);
      page.ctx.drawImage(this.scratch, 0, 0, pw, ph, sx, sy, pw, ph);
      backend.update?.(page.canvas, sx, sy, this.scratch, pw, ph);
    }
    return { src: page.canvas, sx, sy, sw: pw, sh: ph, w, h, page, frame: this.frame, used: ++this.clock };
  }
  room(pw, ph) {
    const current = this.pages[this.pages.length - 1];
    if (current) {
      if (current.x + pw + 2 <= PAGE && ph + 2 <= current.shelfH)
        return current;
      const y = current.shelfY + current.shelfH;
      if (y + ph + 2 <= PAGE) {
        current.shelfY = y;
        current.shelfH = ph + 2;
        current.x = 0;
        return current;
      }
    }
    let free;
    for (const p of this.pages)
      if (p.frame < this.frame - 1 && (!free || p.frame < free.frame))
        free = p;
    if (free) {
      for (const k of free.keys)
        this.entries.delete(k);
      free.keys.length = 0;
      this.pages.splice(this.pages.indexOf(free), 1);
    } else {
      const canvas = makeCanvas(PAGE, PAGE);
      const ctx = canvas.getContext("2d");
      if (!ctx)
        throw new Error("draw.text needs a 2D canvas for rasterising text");
      free = { canvas, ctx, shelfY: 0, shelfH: 0, x: 0, frame: this.frame, keys: [] };
    }
    free.shelfY = 0;
    free.shelfH = ph + 2;
    free.x = 0;
    this.pages.push(free);
    return free;
  }
  own(pw, ph, w, h, draw, backend) {
    const canvas = makeCanvas(pw, ph);
    const ctx = canvas.getContext("2d");
    if (ctx)
      draw(ctx);
    let owned = 1;
    for (const e of this.entries.values())
      if (!e.page)
        owned++;
    if (owned > this.limit) {
      const stale = [...this.entries].filter(([, e]) => !e.page && e.frame < this.frame - 1).sort((a, b) => a[1].used - b[1].used);
      const evict = stale.slice(0, Math.max(64, owned >> 2));
      for (const [k, e] of evict) {
        this.entries.delete(k);
        backend.invalidate(e.src);
      }
      if (owned - evict.length > this.limit)
        this.limit = Math.max(256, owned * 2);
    }
    return { src: canvas, sx: 0, sy: 0, sw: pw, sh: ph, w, h, page: null, frame: this.frame, used: ++this.clock };
  }
}

// vendor/spryte-dist/webgl2.js
init_copies();
init_ktx2();
var UNITS = 8;
var SPRITE = 16;
var PLACED = 32;
var SNAP = 64;
var VERT = `#version 300 es
layout(location=0) in vec2 a_corner;
layout(location=1) in vec4 a_0;      // quad: a, c, e, b    sprite: x, y, rotation, scaleX
layout(location=2) in vec4 a_1;      // quad: d, f, u0, v0  sprite: scaleY, originX, originY, flash
layout(location=3) in vec4 a_2;      // quad: u1, v1, flash sprite: frame x, y, w, h (pixels)
layout(location=4) in float a_flags; // texture unit, + ${SPRITE} for a sprite, + ${PLACED} when x, y are snapped pixels
layout(location=5) in vec4 a_color;  // normalised RGBA
uniform vec2 u_view;
uniform vec4 u_linear;               // the batch's transform, for sprites
uniform vec2 u_mt;
uniform float u_snapok;              // replay: 1 when the transform has no rotation or skew, so ${SNAP} sprites snap
uniform vec3 u_texinfo[${UNITS}];    // 1 / width, 1 / height (negative for targets), v at the top row, per unit
out highp vec2 v_uv;
out highp vec2 v_local;
out vec4 v_color;
out float v_flash;
flat out int v_unit;
void main() {
  v_local = a_corner;
  int flags = int(a_flags + 0.5);
  int unit = flags & 7;
  vec2 p;
  if ((flags & ${SPRITE}) == 0) {
    p = vec2(dot(a_0.xyz, vec3(a_corner, 1.0)), dot(vec3(a_0.w, a_1.xy), vec3(a_corner, 1.0)));
    v_uv = mix(a_1.zw, a_2.xy, a_corner);
    v_flash = a_2.z;
  } else {
    float cs = cos(a_0.z);
    float sn = sin(a_0.z);
    vec2 ab = vec2(cs, sn) * a_0.w;
    vec2 cd = vec2(-sn, cs) * a_1.x;
    vec2 size = a_2.zw;
    mat2 M = mat2(u_linear.xy, u_linear.zw);
    vec2 e = a_0.xy;
    if ((flags & ${PLACED}) == 0) {
      vec2 off = -a_1.yz * size;
      e = M * (ab * off.x + cd * off.y + a_0.xy) + u_mt;
      // The rule draw.sprite applies on the CPU for unrotated pixel art (Math.round == floor(x + 0.5)).
      if ((flags & ${SNAP}) != 0 && u_snapok > 0.5) e = floor(e + 0.5);
    }
    p = (M * ab) * (size.x * a_corner.x) + (M * cd) * (size.y * a_corner.y) + e;
    vec3 t = u_texinfo[unit];
    v_uv = vec2((a_2.x + a_corner.x * size.x) * t.x, t.z + (a_2.y + a_corner.y * size.y) * t.y);
    v_flash = a_1.w;
  }
  vec2 clip = p / u_view * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  v_color = vec4(spryte_toLinear(a_color.rgb) * a_color.a, a_color.a);
  v_unit = unit;
}`;
var COPY_VERT = `#version 300 es
layout(location=0) in vec2 a_corner;
layout(location=1) in vec2 a_pos;
uniform vec2 u_view;
uniform vec4 u_quad;    // a, b, c, d: the unit square onto the sprite
uniform vec2 u_origin;  // e, f for a copy at (0, 0)
uniform vec4 u_linear;  // the current transform's linear part, moving each copy
uniform vec4 u_uv;
uniform float u_snap;
out highp vec2 v_uv;
void main() {
  vec2 e = u_origin + mat2(u_linear.xy, u_linear.zw) * a_pos;
  // Same rule as draw.sprite() for unrotated pixel art: whole pixels (Math.round == floor(x + 0.5)).
  if (u_snap > 0.5) e = floor(e + 0.5);
  vec2 p = mat2(u_quad.xy, u_quad.zw) * a_corner + e;
  vec2 clip = p / u_view * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  v_uv = mix(u_uv.xy, u_uv.zw, a_corner);
}`;
var COPY_FRAG = `#version 300 es
precision mediump float;
in highp vec2 v_uv;
uniform sampler2D u_tex;
uniform vec4 u_color;
uniform float u_flash;
out vec4 outColor;
void main() {
  vec4 t = texture(u_tex, v_uv) * vec4(spryte_toLinear(u_color.rgb) * u_color.a, u_color.a);
  outColor = vec4(mix(t.rgb, vec3(t.a), u_flash), t.a);
}`;
var EACH_VERT = `#version 300 es
layout(location=0) in vec2 a_corner;
layout(location=1) in vec2 a_pos;
layout(location=2) in float a_scale;
layout(location=3) in float a_rot;
layout(location=4) in uint a_color;
layout(location=5) in vec4 a_uv;    // this copy's frame in texture space
layout(location=6) in vec2 a_size;  // this copy's frame size in pixels
layout(location=7) in float a_user; // each.user, read by custom shaders as user()
layout(location=8) in float a_user2; // each.user2, read as user2()
uniform vec2 u_view;
uniform vec4 u_linear;  // current transform, linear part
uniform vec2 u_mt;      // current transform, translation
uniform vec2 u_origin;  // anchor as a fraction of the frame size
uniform vec2 u_scale;
uniform float u_rot;
uniform vec4 u_color;   // shared tint × alpha, straight
uniform float u_snap;
out highp vec2 v_uv;
out highp vec2 v_local;
out highp float v_user;
out highp float v_user2;
out vec4 v_color;
void main() {
  v_local = a_corner;
  v_user = a_user;
  v_user2 = a_user2;
  float r = u_rot + a_rot;
  float cs = cos(r);
  float sn = sin(r);
  vec2 s = u_scale * a_scale;
  vec2 ab = vec2(cs * s.x, sn * s.x);
  vec2 cd = vec2(-sn * s.y, cs * s.y);
  vec2 offset = -u_origin * a_size;
  vec2 l = ab * offset.x + cd * offset.y + a_pos;
  mat2 M = mat2(u_linear.xy, u_linear.zw);
  vec2 e = M * l + u_mt;
  // Like sprite(): unrotated copies land on whole pixels, decided per copy.
  if (u_snap > 0.5 && r == 0.0) e = floor(e + 0.5);
  vec2 p = (M * ab) * (a_size.x * a_corner.x) + (M * cd) * (a_size.y * a_corner.y) + e;
  vec2 clip = p / u_view * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  v_uv = mix(a_uv.xy, a_uv.zw, a_corner);
  vec4 each = vec4(float(a_color >> 24u), float((a_color >> 16u) & 255u), float((a_color >> 8u) & 255u), float(a_color & 255u)) / 255.0;
  vec4 c = u_color * each;
  v_color = vec4(spryte_toLinear(c.rgb) * c.a, c.a);
}`;
var EACH_FRAG = `#version 300 es
precision mediump float;
in highp vec2 v_uv;
in vec4 v_color;
uniform sampler2D u_tex;
uniform float u_flash;
out vec4 outColor;
void main() {
  vec4 t = texture(u_tex, v_uv) * v_color;
  outColor = vec4(mix(t.rgb, vec3(t.a), u_flash), t.a);
}`;
var EACH_FRAG_HEADER = `#version 300 es
precision mediump float;
in highp vec2 v_uv;
in vec4 v_color;
uniform sampler2D u_tex;
uniform float u_flash;
out vec4 outColor;
vec4 source(highp vec2 uv) { return texture(u_tex, uv); }
in highp vec2 v_local;
vec2 frameUv() { return v_local; }
in highp float v_user;
float user() { return v_user; }
in highp float v_user2;
float user2() { return v_user2; }
`;
var EACH_FRAG_MAIN = `
void main() {
  vec4 t = effect(v_color, v_uv);
  outColor = vec4(mix(t.rgb, vec3(t.a), u_flash), t.a);
}`;
var SHAPE_VERT = `#version 300 es
layout(location=0) in vec4 a_posuv;   // x, y, u, v
layout(location=1) in vec4 a_color;   // normalised RGBA
layout(location=2) in vec4 a_extra;   // coverage, flash, texture unit / 255 (255: none)
uniform vec2 u_view;
out highp vec2 v_uv;
out highp vec2 v_local;
out vec4 v_color;
out float v_flash;
flat out int v_unit;
void main() {
  v_local = vec2(0.0);
  vec2 clip = a_posuv.xy / u_view * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  v_uv = a_posuv.zw;
  v_color = vec4(spryte_toLinear(a_color.rgb) * a_color.a, a_color.a) * a_extra.x;
  v_flash = a_extra.y;
  v_unit = int(a_extra.z * 255.0 + 0.5);
}`;
function customSlots(gl, program) {
  const slots = new Map;
  const n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  let unit = UNITS;
  for (let i = 0;i < n; i++) {
    const info = gl.getActiveUniform(program, i);
    if (!info)
      continue;
    const name = info.name.endsWith("[0]") ? info.name.slice(0, -3) : info.name;
    if (name === "u_tex")
      continue;
    const slot = { loc: gl.getUniformLocation(program, name), type: info.type, size: info.size, unit: -1 };
    if (info.type === gl.SAMPLER_2D) {
      const max = gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS);
      if (unit >= max)
        throw new Error(`spryte: custom shader texture \`${name}\` needs unit ${unit}, past this GPU's ${max} (spryte keeps ${UNITS} for sprites)`);
      slot.unit = unit++;
      gl.uniform1i(slot.loc, slot.unit);
    }
    slots.set(name, slot);
  }
  return slots;
}
function slotFor(gl, p, name) {
  let slot = p.slots.get(name);
  if (slot)
    return slot;
  const loc = gl.getUniformLocation(p.program, name);
  const element = /^(.+)\[(\d+)\]$/.exec(name);
  const of = element ? p.slots.get(element[1]) : undefined;
  slot = of && of.unit < 0 ? { loc, type: of.type, size: Math.max(1, of.size - Number(element?.[2])), unit: -1 } : { loc, type: 0, size: 1, unit: -1 };
  p.slots.set(name, slot);
  return slot;
}
function floatsPer(gl, type) {
  if (type === gl.FLOAT)
    return 1;
  if (type === gl.FLOAT_VEC2)
    return 2;
  if (type === gl.FLOAT_VEC3)
    return 3;
  if (type === gl.FLOAT_VEC4)
    return 4;
  return 0;
}
var TYPE_NAMES = { 1: "float", 2: "vec2", 3: "vec3", 4: "vec4" };
var isArrayValue = (slot, value) => value instanceof Float32Array || typeof value !== "number" && slot.size > 1;
function checkUniform(gl, p, target, name, value) {
  const slot = slotFor(gl, p, name);
  if (slot.loc === null)
    return;
  const of = `spryte: uniform \`${name}\``;
  if (typeof value !== "number" && !Array.isArray(value) && !(value instanceof Float32Array)) {
    if (slot.unit < 0)
      throw new Error(`${of} isn't a sampler2D, so set() can't take a texture for it`);
    if (value === target)
      throw new Error(`spryte: shader texture \`${name}\` is the render target being drawn into`);
    return;
  }
  if (!isArrayValue(slot, value))
    return;
  const per = floatsPer(gl, slot.type);
  if (per === 0)
    throw new Error(`${of} isn't a float, vec2, vec3 or vec4 (array), so set() can't take an array for it`);
  const n = value.length;
  if (n === 0 || n % per !== 0 || n > per * slot.size)
    throw new Error(`${of} is ${TYPE_NAMES[per]}${slot.size > 1 ? `[${slot.size}]` : ""}: set() got ${n} numbers, which must be a multiple of ${per} up to ${per * slot.size}`);
}
var FRAG_BASE = `#version 300 es
precision mediump float;
// highp: mediump is fp16 on many mobile GPUs, too coarse to address texels in atlases past ~1024 px.
in highp vec2 v_uv;
in vec4 v_color;
in float v_flash;
flat in int v_unit;
uniform sampler2D u_tex[${UNITS}];
out vec4 outColor;
// A switch, not an if chain: 35% less frame time for a 16-tap effect over 8 textures (RTX 5060, D3D11), same pixels.
vec4 source(highp vec2 uv) {
  switch (v_unit) {
    ${Array.from({ length: UNITS }, (_, i) => `case ${i}: return texture(u_tex[${i}], uv);`).join(`
    `)}
  }
  return vec4(1.0);
}
in highp vec2 v_local;
vec2 frameUv() { return v_local; }
`;
var FRAG_HEADER = `${FRAG_BASE}float user() { return 0.0; }
float user2() { return 0.0; }
`;
var USER_LOC = 9;
var CUSTOM_VERT = VERT.replace(`void main() {
  v_local = a_corner;`, `layout(location=${USER_LOC}) in vec2 a_user;
out highp vec2 v_user;
void main() {
  v_user = a_user;
  v_local = a_corner;`);
var CUSTOM_FRAG_HEADER = `${FRAG_BASE}in highp vec2 v_user;
float user() { return v_user.x; }
float user2() { return v_user.y; }
`;
var FRAG_MAIN = `
void main() {
  vec4 t = effect(v_color, v_uv);
  outColor = vec4(mix(t.rgb, vec3(t.a), v_flash), t.a);
}`;
var FRAG = `${FRAG_HEADER}vec4 effect(vec4 color, highp vec2 uv) { return source(uv) * color; }${FRAG_MAIN}`;
var PRESENT_VERT = `#version 300 es
layout(location=0) in vec2 a_corner;
out highp vec2 v_uv;
void main() {
  v_uv = a_corner;
  gl_Position = vec4(a_corner * 2.0 - 1.0, 0.0, 1.0);
}`;
var PRESENT_FRAG = `#version 300 es
precision highp float;
in highp vec2 v_uv;
uniform sampler2D u_tex;
out vec4 outColor;
void main() {
  vec4 c = texture(u_tex, v_uv);
  vec3 rgb = c.a > 0.0 ? c.rgb / c.a : vec3(0.0);
  vec3 s = mix(rgb * 12.92, 1.055 * pow(rgb, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, rgb));
  outColor = vec4(s * c.a, c.a);
}`;
function eachProgram(gl, program) {
  const u = (name) => gl.getUniformLocation(program, name);
  return {
    program,
    view: u("u_view"),
    w: -1,
    h: -1,
    at: {
      linear: u("u_linear"),
      mt: u("u_mt"),
      origin: u("u_origin"),
      scale: u("u_scale"),
      rot: u("u_rot"),
      color: u("u_color"),
      flash: u("u_flash"),
      snap: u("u_snap")
    }
  };
}
var FLOATS = 13;
var STRIDE = FLOATS * 4 + 4;

class WebGL2Backend {
  mipmaps;
  kind = "webgl2";
  raw;
  gl;
  capacity = 16384;
  data = new ArrayBuffer(this.capacity * STRIDE);
  f32 = new Float32Array(this.data);
  u32 = new Uint32Array(this.data);
  userData;
  userBuffer;
  userUsed = false;
  instanceBuffer;
  textures = new Map;
  white;
  nearest;
  linear;
  trilinear;
  mipped = new WeakSet;
  gpuFormats;
  main;
  active;
  shader = null;
  customs = new Map;
  eachCustoms = new Map;
  vao;
  quadBuffer;
  copyPipe;
  each;
  shapePipe;
  shapes;
  stagingScale = new Float32Array(0);
  stagingRot = new Float32Array(0);
  stagingUser = new Float32Array(0);
  stagingUser2 = new Float32Array(0);
  stagingFrame = new Float32Array(0);
  staging = new Float32Array(0);
  targets = new Map;
  target = null;
  outH = 1;
  viewW = 1;
  generation = 0;
  releases = new Set;
  viewH = 1;
  lost = false;
  onLost = (e) => {
    e.preventDefault();
    this.lost = true;
    this.armed = false;
  };
  onRestored = () => {
    const shader = this.shader;
    this.customs.clear();
    this.eachCustoms.clear();
    this.layers = new WeakMap;
    this.textures.clear();
    this.targets.clear();
    this.out = undefined;
    this.present = undefined;
    this.target = null;
    this.lastSrc = null;
    this.last = undefined;
    this.count = 0;
    this.unitCount = 0;
    this.sprites = false;
    this.armed = false;
    this.setup();
    this.generation++;
    this.releases.clear();
    this.lost = false;
    if (shader)
      this.setShader(shader);
  };
  units = new Array(UNITS).fill(null);
  unitSmooth = new Array(UNITS).fill(false);
  unitCount = 0;
  lastUnit = 0;
  lastSmooth = false;
  lastSrc = null;
  last;
  count = 0;
  remember(src, t) {
    this.lastSrc = t === this.white && src !== null ? null : src;
    this.last = t;
  }
  sprites = false;
  bm = [1, 0, 0, 1, 0, 0];
  unitInfo = new Array(UNITS).fill(undefined);
  unitSrc = new Array(UNITS).fill(null);
  armed = false;
  bver = -1;
  texInfo = new Float32Array(UNITS * 3);
  fallback = [1, 0, 0, 1, 0, 0];
  blend = "normal";
  submitted = 0;
  get drawCalls() {
    return this.submitted + (this.count > 0 || (this.shapes?.count ?? 0) > 0 ? 1 : 0);
  }
  constructor(gl, mipmaps = false) {
    this.mipmaps = mipmaps;
    this.gl = gl;
    this.raw = { kind: "webgl2", gl };
    this.setup();
    gl.canvas.addEventListener("webglcontextlost", this.onLost);
    gl.canvas.addEventListener("webglcontextrestored", this.onRestored);
  }
  supportsTarget(format) {
    if (format === "rgba8")
      return true;
    const gl = this.gl;
    return !!(gl.getExtension("EXT_color_buffer_float") ?? gl.getExtension("EXT_color_buffer_half_float"));
  }
  get contextLost() {
    return this.lost;
  }
  setup() {
    const gl = this.gl;
    this.outH = gl.drawingBufferHeight;
    const program = link(gl, VERT, FRAG);
    this.userBuffer = undefined;
    this.main = batchProgram(gl, program);
    this.active = this.main;
    this.shader = null;
    gl.useProgram(program);
    gl.uniform1iv(gl.getUniformLocation(program, "u_tex"), Array.from({ length: UNITS }, (_, i) => i));
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const quad = gl.createBuffer();
    this.quadBuffer = quad;
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const instances = gl.createBuffer();
    if (!instances)
      throw new Error("WebGL2: could not create instance buffer");
    this.instanceBuffer = instances;
    gl.bindBuffer(gl.ARRAY_BUFFER, instances);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    const attr = (loc, size, type, normalise, offset) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, type, normalise, STRIDE, offset);
      gl.vertexAttribDivisor(loc, 1);
    };
    attr(1, 4, gl.FLOAT, false, 0);
    attr(2, 4, gl.FLOAT, false, 16);
    attr(3, 4, gl.FLOAT, false, 32);
    attr(4, 1, gl.FLOAT, false, 48);
    attr(5, 4, gl.UNSIGNED_BYTE, true, 52);
    gl.enable(gl.BLEND);
    this.applyBlend();
    const opaque = new Uint8Array([255, 255, 255, 255]);
    const whiteTex = gl.createTexture();
    if (!whiteTex)
      throw new Error("WebGL2: could not create texture");
    gl.bindTexture(gl.TEXTURE_2D, whiteTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, opaque);
    this.white = { tex: whiteTex, iw: 1, ih: 1, v0: 0 };
    this.wrap();
    this.nearest = sampler(gl, gl.NEAREST);
    this.linear = sampler(gl, gl.LINEAR);
    this.trilinear = sampler(gl, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
    this.mipped = new WeakSet;
    this.copyPipe = this.copyPipeline(quad);
    this.each = this.eachPipeline(quad);
    this.shapePipe = undefined;
    gl.useProgram(program);
    gl.bindVertexArray(this.vao);
  }
  begin(clear, width, height) {
    if (this.lost)
      return;
    this.count = 0;
    this.unitCount = 0;
    this.sprites = false;
    this.armed = false;
    if (this.shapes) {
      this.shapes.count = 0;
      this.shapes.icount = 0;
    }
    this.target = null;
    this.bindOutput();
    if (this.active !== this.main)
      this.setShader(null);
    this.viewW = width;
    this.viewH = height;
    if (clear !== null)
      this.clearTo(clear);
    this.submitted = 0;
  }
  clearTo(clear) {
    const gl = this.gl;
    const a = (clear & 255) / 255;
    const ch = this.linearOut ? byteToLinear : (b) => b / 255;
    gl.clearColor(ch(clear >>> 24) * a, ch(clear >>> 16 & 255) * a, ch(clear >>> 8 & 255) * a, a);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
  get linearOut() {
    return linearContexts.has(this.gl);
  }
  out;
  present;
  outputFramebuffer() {
    if (!this.linearOut)
      return null;
    const gl = this.gl;
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    if (this.out && this.out.w === w && this.out.h === h)
      return this.out.fbo;
    if (this.out) {
      gl.deleteFramebuffer(this.out.fbo);
      gl.deleteTexture(this.out.tex);
    }
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo)
      throw new Error("WebGL2: could not create the linear-light framebuffer");
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.SRGB8_ALPHA8, w, h);
    this.wrap();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    this.out = { fbo, tex, w, h };
    gl.bindTexture(gl.TEXTURE_2D, this.white.tex);
    this.units[0] = null;
    this.lastSrc = null;
    return fbo;
  }
  presentOut() {
    const gl = this.gl;
    const out = this.out;
    if (!out)
      return;
    if (!this.present) {
      const program = link(gl, PRESENT_VERT, PRESENT_FRAG, "spryte linear-light present");
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.present = { program, vao };
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, out.w, out.h);
    gl.disable(gl.BLEND);
    gl.useProgram(this.present.program);
    gl.bindVertexArray(this.present.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, out.tex);
    gl.bindSampler(0, this.nearest);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindTexture(gl.TEXTURE_2D, this.white.tex);
    gl.enable(gl.BLEND);
    gl.useProgram(this.active.program);
    gl.bindVertexArray(this.vao);
    this.units[0] = null;
    this.lastSrc = null;
  }
  bindOutput() {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.outputFramebuffer());
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    this.outH = gl.drawingBufferHeight;
  }
  quad(m, src, sx, sy, sw, sh, color, flash, smooth) {
    if (this.lost)
      return;
    if (this.shader && this.shapes && this.shapes.count > 0)
      this.flushShapes();
    if (src !== null && src === this.target)
      throw new Error("spryte: can't draw a render target into itself");
    const t = src === null ? this.white : src === this.lastSrc && this.last ? this.last : this.texture(src);
    const sameAsLast = t === this.last;
    this.remember(src, t);
    if (this.count === this.capacity)
      this.flush();
    const unit = this.unitFor(t, smooth, sameAsLast, src);
    const shapes = this.shapes;
    if (shapes && shapes.count > 0 && !this.shader) {
      shapes.sprite(m, sx * t.iw, t.v0 + sy * t.ih, (sx + sw) * t.iw, t.v0 + (sy + sh) * t.ih, color === 4294967295 ? color : bytes(color), flash, unit);
      return;
    }
    const f = this.count * (STRIDE / 4);
    const { f32 } = this;
    f32[f] = m[0];
    f32[f + 1] = m[2];
    f32[f + 2] = m[4];
    f32[f + 3] = m[1];
    f32[f + 4] = m[3];
    f32[f + 5] = m[5];
    f32[f + 6] = sx * t.iw;
    f32[f + 7] = t.v0 + sy * t.ih;
    f32[f + 8] = (sx + sw) * t.iw;
    f32[f + 9] = t.v0 + (sy + sh) * t.ih;
    f32[f + 10] = flash;
    f32[f + 12] = unit;
    this.u32[f + 13] = color === 4294967295 ? color : bytes(color);
    this.count++;
  }
  sprite(ver, m, fr, x, y, o, color, smooth) {
    const origin = o.origin;
    const ox = origin ? origin[0] : 0.5;
    const oy = origin ? origin[1] : 0.5;
    const sx = (o.scaleX ?? 1) * (o.flipX ? -1 : 1);
    const sy = (o.scaleY ?? 1) * (o.flipY ? -1 : 1);
    const r = o.rotation ?? 0;
    const flash = o.flash ?? 0;
    written: {
      if (this.armed && ver === this.bver && this.count < this.capacity) {
        const src = fr.image;
        const us = this.unitSrc;
        const sm = this.unitSmooth;
        for (let i = 0;i < this.unitCount; i++)
          if (us[i] === src && sm[i] === smooth) {
            this.write(i, m, fr, x, y, ox, oy, sx, sy, r, color, flash, smooth);
            break written;
          }
      }
      this.place(m, fr, x, y, ox, oy, sx, sy, r, color, flash, smooth);
      const bm = this.bm;
      this.armed = this.sprites && !(this.shapes && this.shapes.count > 0) && m[0] === bm[0] && m[1] === bm[1] && m[2] === bm[2] && m[3] === bm[3] && m[4] === bm[4] && m[5] === bm[5];
      this.bver = ver;
    }
    if (this.shader)
      this.userOf(o);
  }
  userOf(o) {
    if (o.user === undefined && o.user2 === undefined || this.lost || this.count === 0)
      return;
    this.userData ??= new Float32Array(this.capacity * 2);
    const i = (this.count - 1) * 2;
    this.userData[i] = o.user ?? 0;
    this.userData[i + 1] = o.user2 ?? 0;
    this.userUsed = true;
  }
  layers = new WeakMap;
  replay(layer, m) {
    if (this.lost)
      return true;
    let built = this.layers.get(layer);
    if (!built) {
      const fresh = this.buildLayer(layer);
      if (!fresh)
        return false;
      built = fresh;
      this.layers.set(layer, built);
    }
    this.flush();
    const gl = this.gl;
    const p = this.active;
    this.syncView(p);
    gl.uniform4f(p.linear, m[0], m[1], m[2], m[3]);
    gl.uniform2f(p.mt, m[4], m[5]);
    gl.uniform1f(p.snapok, m[1] === 0 && m[2] === 0 ? 1 : 0);
    const info = this.texInfo;
    const resolved = [];
    for (const seg of built.segments) {
      resolved.length = 0;
      for (const src of seg.srcs)
        resolved.push(this.texture(src));
      for (let i = 0;i < resolved.length; i++) {
        const t = resolved[i];
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, t.tex);
        gl.bindSampler(i, this.samplerFor(t.tex, seg.smooth[i] === true));
        info[i * 3] = t.iw;
        info[i * 3 + 1] = t.ih;
        info[i * 3 + 2] = t.v0;
      }
      gl.uniform3fv(p.texinfo, info);
      gl.bindVertexArray(seg.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, seg.count);
      this.submitted++;
    }
    gl.bindVertexArray(this.vao);
    this.lastSrc = null;
    this.last = undefined;
    gl.uniform1f(p.snapok, 0);
    return true;
  }
  buildLayer(layer) {
    const items = layer.items;
    for (const it of items)
      if (it.m[0] !== 1 || it.m[1] !== 0 || it.m[2] !== 0 || it.m[3] !== 1)
        return;
    const gl = this.gl;
    const built = { segments: [] };
    let start = 0;
    while (start < items.length) {
      const srcs = [];
      const smooth = [];
      const units = [];
      let end = start;
      for (;end < items.length; end++) {
        const it = items[end];
        const src = it.frame.image;
        const sm = it.o.smooth === true;
        let unit = srcs.findIndex((s, i) => s === src && smooth[i] === sm);
        if (unit < 0) {
          if (srcs.length === UNITS)
            break;
          unit = srcs.push(src) - 1;
          smooth.push(sm);
        }
        units.push(unit);
      }
      const count = end - start;
      const data = new ArrayBuffer(count * STRIDE);
      const f32 = new Float32Array(data);
      const u32 = new Uint32Array(data);
      for (let i = 0;i < count; i++) {
        const it = items[start + i];
        const o = it.o;
        const fr = it.frame;
        const r = o.rotation ?? 0;
        const f = i * (STRIDE / 4);
        f32[f] = it.x + it.m[4];
        f32[f + 1] = it.y + it.m[5];
        f32[f + 2] = r;
        f32[f + 3] = (o.scaleX ?? 1) * (o.flipX ? -1 : 1);
        f32[f + 4] = (o.scaleY ?? 1) * (o.flipY ? -1 : 1);
        f32[f + 5] = o.origin ? o.origin[0] : 0.5;
        f32[f + 6] = o.origin ? o.origin[1] : 0.5;
        f32[f + 7] = o.flash ?? 0;
        f32[f + 8] = fr.x;
        f32[f + 9] = fr.y;
        f32[f + 10] = fr.w;
        f32[f + 11] = fr.h;
        f32[f + 12] = units[i] + SPRITE + (!o.smooth && r === 0 ? SNAP : 0);
        u32[f + 13] = it.color === 4294967295 ? it.color : bytes(it.color);
      }
      const buffer = gl.createBuffer();
      const vao = gl.createVertexArray();
      if (!buffer || !vao)
        throw new Error("WebGL2: could not create a layer buffer");
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const attr = (loc, size, type, normalise, offset) => {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, type, normalise, STRIDE, offset);
        gl.vertexAttribDivisor(loc, 1);
      };
      attr(1, 4, gl.FLOAT, false, 0);
      attr(2, 4, gl.FLOAT, false, 16);
      attr(3, 4, gl.FLOAT, false, 32);
      attr(4, 1, gl.FLOAT, false, 48);
      attr(5, 4, gl.UNSIGNED_BYTE, true, 52);
      built.segments.push({ buffer, vao, count, srcs, smooth });
      start = end;
    }
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuffer);
    layer.onDispose(() => {
      if (this.layers.get(layer) !== built)
        return;
      this.layers.delete(layer);
      for (const seg of built.segments) {
        gl.deleteBuffer(seg.buffer);
        gl.deleteVertexArray(seg.vao);
      }
    });
    return built;
  }
  place(m, fr, x, y, ox, oy, sx, sy, r, color, flash, smooth) {
    if (this.lost)
      return;
    const bm = this.bm;
    const shapes = this.shapes;
    if (this.sprites && (m[0] !== bm[0] || m[1] !== bm[1] || m[2] !== bm[2] || m[3] !== bm[3] || m[4] !== bm[4] || m[5] !== bm[5]) || shapes && shapes.count > 0 && !this.shader) {
      const q = this.fallback;
      placeAt(m, fr.w, fr.h, x, y, ox, oy, sx, sy, r, q);
      if (!smooth && q[1] === 0 && q[2] === 0) {
        q[4] = pixel(q[4]);
        q[5] = pixel(q[5]);
      }
      this.quad(q, fr.image, fr.x, fr.y, fr.w, fr.h, color, flash, smooth);
      return;
    }
    if (shapes && shapes.count > 0)
      this.flushShapes();
    const src = fr.image;
    if (src === this.target)
      throw new Error("spryte: can't draw a render target into itself");
    const t = src === this.lastSrc && this.last ? this.last : this.texture(src);
    const sameAsLast = t === this.last;
    this.remember(src, t);
    if (this.count === this.capacity)
      this.flush();
    const unit = this.unitFor(t, smooth, sameAsLast, src);
    if (!this.sprites) {
      for (let i = 0;i < 6; i++)
        bm[i] = m[i];
      this.sprites = true;
    }
    this.write(unit, m, fr, x, y, ox, oy, sx, sy, r, color, flash, smooth);
  }
  write(unit, m, fr, x, y, ox, oy, sx, sy, r, color, flash, smooth) {
    const f = this.count * (STRIDE / 4);
    const { f32 } = this;
    let flags = unit + SPRITE;
    if (!smooth && r === 0 && m[1] === 0 && m[2] === 0) {
      const lx = sx * (-ox * fr.w) + x;
      const ly = sy * (-oy * fr.h) + y;
      f32[f] = pixel(m[0] * lx + m[4]);
      f32[f + 1] = pixel(m[3] * ly + m[5]);
      flags += PLACED;
    } else {
      f32[f] = x;
      f32[f + 1] = y;
    }
    f32[f + 2] = r;
    f32[f + 3] = sx;
    f32[f + 4] = sy;
    f32[f + 5] = ox;
    f32[f + 6] = oy;
    f32[f + 7] = flash;
    f32[f + 8] = fr.x;
    f32[f + 9] = fr.y;
    f32[f + 10] = fr.w;
    f32[f + 11] = fr.h;
    f32[f + 12] = flags;
    this.u32[f + 13] = color === 4294967295 ? color : bytes(color);
    this.count++;
  }
  unitFor(t, smooth, sameAsLast, src) {
    let unit = sameAsLast && smooth === this.lastSmooth && this.lastUnit < this.unitCount && this.units[this.lastUnit] === t.tex ? this.lastUnit : -1;
    if (unit < 0)
      for (let i = 0;i < this.unitCount; i++) {
        if (this.units[i] === t.tex && this.unitSmooth[i] === smooth) {
          unit = i;
          break;
        }
      }
    if (unit < 0) {
      if (this.unitCount === UNITS)
        this.flush();
      unit = this.unitCount++;
      this.units[unit] = t.tex;
      this.unitSmooth[unit] = smooth;
      this.unitInfo[unit] = t;
      this.unitSrc[unit] = src;
    }
    this.lastUnit = unit;
    this.lastSmooth = smooth;
    return unit;
  }
  quads(t, m, positions, count, src, sx, sy, sw, sh, color, flash, smooth, snap) {
    if (this.lost || count <= 0)
      return;
    if (src === this.target)
      throw new Error("spryte: can't draw a render target into itself");
    this.flush();
    const gl = this.gl;
    const tex = src === this.lastSrc && this.last ? this.last : this.texture(src);
    this.remember(src, tex);
    const c = this.copyPipe;
    gl.useProgram(c.program);
    gl.bindVertexArray(c.vao);
    this.syncView(c);
    gl.uniform4f(c.quad, t[0], t[1], t[2], t[3]);
    gl.uniform2f(c.origin, t[4], t[5]);
    gl.uniform4f(c.linear, m[0], m[1], m[2], m[3]);
    gl.uniform4f(c.uv, sx * tex.iw, tex.v0 + sy * tex.ih, (sx + sw) * tex.iw, tex.v0 + (sy + sh) * tex.ih);
    gl.uniform4f(c.color, (color >>> 24) / 255, (color >>> 16 & 255) / 255, (color >>> 8 & 255) / 255, (color & 255) / 255);
    gl.uniform1f(c.flash, flash);
    gl.uniform1f(c.snap, snap ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex.tex);
    gl.bindSampler(0, this.samplerFor(tex.tex, smooth));
    gl.bindBuffer(gl.ARRAY_BUFFER, c.buffer);
    let data;
    if (positions instanceof Float32Array)
      data = positions;
    else {
      if (this.staging.length < count * 2)
        this.staging = new Float32Array(count * 2);
      data = this.staging;
      for (let i = 0;i < count * 2; i++)
        data[i] = positions[i];
    }
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW, 0, count * 2);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    this.submitted++;
    gl.useProgram(this.active.program);
    gl.bindVertexArray(this.vao);
  }
  external(run) {
    if (this.lost)
      return;
    this.flush();
    const gl = this.gl;
    run(gl, {
      width: this.viewW,
      height: this.viewH,
      generation: this.generation,
      link: (vertex, fragment, label) => link(gl, vertex, fragment, label),
      release: (free) => this.releases.add(free)
    });
    this.submitted++;
    gl.useProgram(this.active.program);
    gl.bindVertexArray(this.vao);
  }
  copies(c) {
    if (this.lost || c.count <= 0)
      return;
    if (c.mixed) {
      const q = [1, 0, 0, 1, 0, 0];
      for (let i = 0;i < c.count; i++) {
        const f = frameAt(c, i);
        if (f.image === this.target)
          throw new Error("spryte: can't draw a render target into itself");
        const color = copyAt(c, i, q, f);
        this.quad(q, f.image, f.x, f.y, f.w, f.h, color, c.flash, c.smooth);
      }
      return;
    }
    const src = c.frame.image;
    if (src === this.target)
      throw new Error("spryte: can't draw a render target into itself");
    this.flush();
    const gl = this.gl;
    const tex = src === this.lastSrc && this.last ? this.last : this.texture(src);
    this.remember(src, tex);
    const p = this.each;
    const shader = this.shader;
    const prog = shader ? this.eachCustom(shader) : p;
    const at = prog.at;
    gl.useProgram(prog.program);
    gl.bindVertexArray(p.vao);
    this.syncView(prog);
    if (shader)
      this.syncUniforms(shader, prog);
    const m = c.m;
    gl.uniform4f(at.linear, m[0], m[1], m[2], m[3]);
    gl.uniform2f(at.mt, m[4], m[5]);
    gl.uniform2f(at.origin, c.originX, c.originY);
    gl.uniform2f(at.scale, c.scaleX, c.scaleY);
    gl.uniform1f(at.rot, c.rotation);
    const col = c.color;
    gl.uniform4f(at.color, (col >>> 24) / 255, (col >>> 16 & 255) / 255, (col >>> 8 & 255) / 255, (col & 255) / 255);
    gl.uniform1f(at.flash, c.flash);
    gl.uniform1f(at.snap, c.snap ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex.tex);
    gl.bindSampler(0, this.samplerFor(tex.tex, c.smooth));
    const n = c.count;
    const e = c.each;
    const bytes = c.stride * 4;
    if (e.stride) {
      gl.bindBuffer(gl.ARRAY_BUFFER, p.buffers[0]);
      gl.bufferData(gl.ARRAY_BUFFER, c.positions, gl.STREAM_DRAW, 0, n * c.stride);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, bytes, c.offset * 4);
      gl.enableVertexAttribArray(1);
    } else
      this.attribute(1, 2, p.buffers[0], c.positions, n * 2, "staging");
    for (const [loc, field, rest, staging] of [
      [2, e.scale, 1, "stagingScale"],
      [3, e.rotation, 0, "stagingRot"],
      [7, e.user, 0, "stagingUser"],
      [8, e.user2, 0, "stagingUser2"]
    ]) {
      if (field === undefined) {
        gl.disableVertexAttribArray(loc);
        gl.vertexAttrib1f(loc, rest);
      } else if (typeof field === "number") {
        gl.bindBuffer(gl.ARRAY_BUFFER, p.buffers[0]);
        gl.vertexAttribPointer(loc, 1, gl.FLOAT, false, bytes, field * 4);
        gl.enableVertexAttribArray(loc);
      } else
        this.attribute(loc, 1, p.buffers[loc === 7 ? 5 : loc === 8 ? 6 : loc - 1], field, n, staging);
    }
    const color = e.color;
    if (color === undefined) {
      gl.disableVertexAttribArray(4);
      gl.vertexAttribI4ui(4, 4294967295, 0, 0, 0);
    } else {
      if (typeof color === "number") {
        gl.bindBuffer(gl.ARRAY_BUFFER, p.buffers[0]);
        gl.vertexAttribIPointer(4, 1, gl.UNSIGNED_INT, bytes, color * 4);
      } else {
        gl.bindBuffer(gl.ARRAY_BUFFER, p.buffers[3]);
        gl.bufferData(gl.ARRAY_BUFFER, color, gl.STREAM_DRAW, 0, n);
        gl.vertexAttribIPointer(4, 1, gl.UNSIGNED_INT, 0, 0);
      }
      gl.enableVertexAttribArray(4);
    }
    if (c.frames) {
      if (this.stagingFrame.length < n * 6)
        this.stagingFrame = new Float32Array(n * 6);
      const out = this.stagingFrame;
      for (let i = 0;i < n; i++) {
        const f = frameAt(c, i);
        const o = i * 6;
        out[o] = f.x * tex.iw;
        out[o + 1] = tex.v0 + f.y * tex.ih;
        out[o + 2] = (f.x + f.w) * tex.iw;
        out[o + 3] = tex.v0 + (f.y + f.h) * tex.ih;
        out[o + 4] = f.w;
        out[o + 5] = f.h;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, p.buffers[4]);
      gl.bufferData(gl.ARRAY_BUFFER, out, gl.STREAM_DRAW, 0, n * 6);
      gl.enableVertexAttribArray(5);
      gl.enableVertexAttribArray(6);
    } else {
      const f = c.frame;
      gl.disableVertexAttribArray(5);
      gl.disableVertexAttribArray(6);
      gl.vertexAttrib4f(5, f.x * tex.iw, tex.v0 + f.y * tex.ih, (f.x + f.w) * tex.iw, tex.v0 + (f.y + f.h) * tex.ih);
      gl.vertexAttrib2f(6, f.w, f.h);
    }
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    this.submitted++;
    gl.useProgram(this.active.program);
    gl.bindVertexArray(this.vao);
  }
  attribute(loc, size, buffer, data, length, staging) {
    const gl = this.gl;
    let out;
    if (data instanceof Float32Array)
      out = data;
    else {
      if (this[staging].length < length)
        this[staging] = new Float32Array(length);
      out = this[staging];
      for (let i = 0;i < length; i++)
        out[i] = data[i];
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, out, gl.STREAM_DRAW, 0, length);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(loc);
  }
  setBlend(mode) {
    if (mode === this.blend || this.lost)
      return;
    this.flush();
    this.blend = mode;
    this.applyBlend();
  }
  setClip(rect) {
    if (this.lost)
      return;
    this.flush();
    const gl = this.gl;
    if (!rect) {
      gl.disable(gl.SCISSOR_TEST);
      return;
    }
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(rect.x, this.outH - rect.y - rect.h, rect.w, rect.h);
  }
  end() {
    this.flush();
    this.gl.disable(this.gl.SCISSOR_TEST);
    if (this.linearOut && !this.lost)
      this.presentOut();
  }
  resize() {}
  lend(key, tex, w, h) {
    const cached = this.textures.get(key);
    if (cached?.tex === tex && cached.iw === 1 / w && cached.ih === 1 / h)
      return;
    this.textures.set(key, { tex, iw: 1 / w, ih: 1 / h, v0: 0, borrowed: true });
    if (this.lastSrc === key)
      this.lastSrc = null;
  }
  update(dst, x, y, from, w, h) {
    const cached = this.textures.get(dst);
    if (!cached || cached.borrowed)
      return;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, cached.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !isStraight(dst));
    if (from.width === w && from.height === h)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, from);
    else
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, from);
    if (this.mipped.has(cached.tex))
      gl.generateMipmap(gl.TEXTURE_2D);
  }
  invalidate(src) {
    if (src instanceof RenderTarget)
      return;
    const cached = this.textures.get(src);
    if (!cached)
      return;
    this.flush();
    if (!cached.borrowed)
      this.gl.deleteTexture(cached.tex);
    this.textures.delete(src);
    if (this.lastSrc === src)
      this.lastSrc = null;
  }
  dispose() {
    const gl = this.gl;
    if (!this.lost)
      for (const release of this.releases)
        release();
    this.releases.clear();
    gl.canvas.removeEventListener("webglcontextlost", this.onLost);
    gl.canvas.removeEventListener("webglcontextrestored", this.onRestored);
    if (!this.lost) {
      for (const { tex, borrowed } of this.textures.values())
        if (!borrowed)
          gl.deleteTexture(tex);
      gl.deleteTexture(this.white.tex);
      gl.deleteSampler(this.nearest);
      gl.deleteSampler(this.linear);
      gl.deleteSampler(this.trilinear);
      gl.deleteBuffer(this.instanceBuffer);
      gl.deleteBuffer(this.quadBuffer);
      gl.deleteVertexArray(this.vao);
      gl.deleteProgram(this.main.program);
      for (const custom of this.customs.values())
        gl.deleteProgram(custom.program);
      for (const custom of this.eachCustoms.values())
        gl.deleteProgram(custom.program);
      for (const { fbo } of this.targets.values())
        gl.deleteFramebuffer(fbo);
      gl.deleteProgram(this.copyPipe.program);
      gl.deleteVertexArray(this.copyPipe.vao);
      gl.deleteBuffer(this.copyPipe.buffer);
      gl.deleteProgram(this.each.program);
      gl.deleteVertexArray(this.each.vao);
      for (const b of this.each.buffers)
        gl.deleteBuffer(b);
      if (this.shapePipe) {
        gl.deleteProgram(this.shapePipe.program);
        gl.deleteVertexArray(this.shapePipe.vao);
        gl.deleteBuffer(this.shapePipe.buffer);
        gl.deleteBuffer(this.shapePipe.indices);
      }
    }
    this.textures.clear();
    this.targets.clear();
    this.customs.clear();
    this.eachCustoms.clear();
    this.lastSrc = null;
    this.last = undefined;
  }
  setShader(shader) {
    if (shader === this.shader)
      return;
    this.flush();
    const next = this.lost ? null : shader ? this.custom(shader) : this.main;
    if (shader && next)
      try {
        this.checkAll(shader, next, this.target);
      } catch (e) {
        this.gl.useProgram(this.active.program);
        throw e;
      }
    if (this.shader)
      this.shader.onChange = undefined;
    this.shader = shader;
    if (!next)
      return;
    this.active = next;
    this.gl.useProgram(next.program);
    if (shader)
      shader.onChange = (name, value) => {
        checkUniform(this.gl, next, this.target, name, value);
        this.flush();
      };
  }
  checkAll(shader, p, target) {
    for (const [name, value] of shader.uniforms)
      checkUniform(this.gl, p, target, name, value);
    for (const [name, { source }] of shader.textures)
      checkUniform(this.gl, p, target, name, source);
  }
  setTarget(target, clear, width, height) {
    if (this.lost) {
      this.target = target;
      return;
    }
    if (this.shader)
      this.checkAll(this.shader, this.active, target);
    this.flush();
    const gl = this.gl;
    if (target) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.targetStore(target).fbo);
      gl.viewport(0, 0, target.width, target.height);
      this.outH = target.height;
      const white = this.white.tex;
      for (let i = UNITS - 1;i >= 0; i--) {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, white);
      }
    } else
      this.bindOutput();
    this.target = target;
    this.viewW = width;
    this.viewH = height;
    if (clear !== null)
      this.clearTo(clear);
  }
  disposeTarget(target) {
    if (target === this.target)
      throw new Error("spryte: can't dispose a render target while drawing into it");
    const store = this.targets.get(target);
    if (!store)
      return;
    this.flush();
    if (!this.lost) {
      this.gl.deleteFramebuffer(store.fbo);
      this.gl.deleteTexture(store.cached.tex);
    }
    this.targets.delete(target);
    this.textures.delete(target);
    if (this.lastSrc === target) {
      this.lastSrc = null;
      this.last = undefined;
    }
  }
  targetStore(target) {
    let store = this.targets.get(target);
    if (store)
      return store;
    const gl = this.gl;
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    if (target.width > max || target.height > max)
      throw new Error(`spryte: render target ${target.width}×${target.height} is larger than this GPU's limit of ${max}×${max}`);
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo)
      throw new Error("WebGL2: could not create a render target");
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (target.format === "rgba16f" && this.supportsTarget("rgba16f")) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, target.width, target.height, 0, gl.RGBA, gl.HALF_FLOAT, null);
    } else {
      const format = this.linearOut && !isData(target) ? gl.SRGB8_ALPHA8 : gl.RGBA;
      gl.texImage2D(gl.TEXTURE_2D, 0, format, target.width, target.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    this.wrap();
    const previous = this.target ? this.targets.get(this.target)?.fbo ?? null : this.outputFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, previous);
      gl.deleteFramebuffer(fbo);
      gl.deleteTexture(tex);
      throw new Error(`spryte: render target ${target.width}×${target.height} could not be created (framebuffer status 0x${status.toString(16)})`);
    }
    const scissor = gl.isEnabled(gl.SCISSOR_TEST);
    if (scissor)
      gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (scissor)
      gl.enable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, previous);
    store = { fbo, cached: { tex, iw: 1 / target.width, ih: -1 / target.height, v0: 1 } };
    this.targets.set(target, store);
    this.textures.set(target, store.cached);
    return store;
  }
  eachPipeline(quad) {
    const gl = this.gl;
    const program = link(gl, EACH_VERT, EACH_FRAG);
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, "u_tex"), 0);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const buffers = [];
    for (const [loc, size] of [
      [1, 2],
      [2, 1],
      [3, 1],
      [4, 1],
      [5, 4],
      [7, 1],
      [8, 1]
    ]) {
      const b = gl.createBuffer();
      if (!b)
        throw new Error("WebGL2: could not create buffer");
      buffers.push(b);
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      if (loc === 4)
        gl.vertexAttribIPointer(loc, size, gl.UNSIGNED_INT, 0, 0);
      else
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(loc, 1);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[4]);
    gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(6, 2, gl.FLOAT, false, 24, 16);
    gl.vertexAttribDivisor(6, 1);
    return { ...eachProgram(gl, program), vao, buffers };
  }
  eachCustom(shader) {
    let p = this.eachCustoms.get(shader);
    if (p)
      return p;
    const gl = this.gl;
    const program = link(gl, EACH_VERT, `${EACH_FRAG_HEADER}#line 1
${shader.source}
${EACH_FRAG_MAIN}`, "custom shader");
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, "u_tex"), 0);
    p = { ...eachProgram(gl, program), slots: this.slotsOf(program) };
    this.eachCustoms.set(shader, p);
    return p;
  }
  copyPipeline(quad) {
    const gl = this.gl;
    const program = link(gl, COPY_VERT, COPY_FRAG);
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, "u_tex"), 0);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const buffer = gl.createBuffer();
    if (!buffer)
      throw new Error("WebGL2: could not create buffer");
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(1, 1);
    const at = (name) => gl.getUniformLocation(program, name);
    return {
      program,
      vao,
      buffer,
      view: at("u_view"),
      w: -1,
      h: -1,
      quad: at("u_quad"),
      origin: at("u_origin"),
      linear: at("u_linear"),
      uv: at("u_uv"),
      color: at("u_color"),
      flash: at("u_flash"),
      snap: at("u_snap")
    };
  }
  path(m, points, n, closed, width, color, aa, tessellator) {
    if (this.lost)
      return;
    if (this.count > 0)
      this.flush();
    this.shapes ??= new tessellator;
    this.shapes.add(m, points, n, closed, width, bytes(color), aa);
  }
  mesh(m, src, sx, sy, _sw, _sh, xy, uv, indices, icount, color, flash, smooth, triangles) {
    if (this.lost)
      return;
    if (src === this.target)
      throw new Error("spryte: can't draw a render target into itself");
    if (this.count > 0)
      this.flush();
    const t = src === this.lastSrc && this.last ? this.last : this.texture(src);
    const sameAsLast = t === this.last;
    this.remember(src, t);
    const unit = this.unitFor(t, smooth, sameAsLast, src);
    this.shapes ??= new triangles;
    this.shapes.mesh(m, xy, uv, indices, icount, sx * t.iw, t.v0 + sy * t.ih, t.iw, t.ih, bytes(color), flash, unit);
  }
  flushShapes() {
    const s = this.shapes;
    if (!s || s.count === 0)
      return;
    if (this.lost) {
      s.count = 0;
      s.icount = 0;
      return;
    }
    const gl = this.gl;
    this.shapePipe ??= this.shapePipeline();
    const p = this.shapePipe;
    for (let i = 0;i < this.unitCount; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, this.units[i] ?? null);
      gl.bindSampler(i, this.samplerFor(this.units[i], this.unitSmooth[i] === true));
    }
    this.unitCount = 0;
    this.armed = false;
    gl.useProgram(p.program);
    gl.bindVertexArray(p.vao);
    this.syncView(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, p.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, s.f32, gl.STREAM_DRAW, 0, s.count * 6);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, s.indices, gl.STREAM_DRAW, 0, s.icount);
    gl.drawElements(gl.TRIANGLES, s.icount, gl.UNSIGNED_INT, 0);
    this.submitted++;
    s.count = 0;
    s.icount = 0;
    gl.useProgram(this.active.program);
    gl.bindVertexArray(this.vao);
  }
  shapePipeline() {
    const gl = this.gl;
    const program = link(gl, SHAPE_VERT, FRAG, "shape");
    gl.useProgram(program);
    gl.uniform1iv(gl.getUniformLocation(program, "u_tex"), Array.from({ length: UNITS }, (_, i) => i));
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    const indices = gl.createBuffer();
    if (!buffer || !indices)
      throw new Error("WebGL2: could not create shape buffer");
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 24, 16);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 24, 20);
    return { program, view: gl.getUniformLocation(program, "u_view"), w: -1, h: -1, vao, buffer, indices };
  }
  flush() {
    this.flushShapes();
    if (this.lost || this.count === 0) {
      if (this.userUsed)
        this.userData?.fill(0);
      this.userUsed = false;
      this.count = 0;
      this.unitCount = 0;
      this.armed = false;
      this.sprites = false;
      return;
    }
    const gl = this.gl;
    const p = this.active;
    if (this.shader)
      this.syncUniforms(this.shader, p);
    for (let i = 0;i < this.unitCount; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, this.units[i] ?? null);
      gl.bindSampler(i, this.samplerFor(this.units[i], this.unitSmooth[i] === true));
    }
    this.syncView(p);
    if (this.sprites) {
      const bm = this.bm;
      gl.uniform4f(p.linear, bm[0], bm[1], bm[2], bm[3]);
      gl.uniform2f(p.mt, bm[4], bm[5]);
      const info = this.texInfo;
      for (let i = 0;i < this.unitCount; i++) {
        const t = this.unitInfo[i];
        info[i * 3] = t.iw;
        info[i * 3 + 1] = t.ih;
        info[i * 3 + 2] = t.v0;
      }
      gl.uniform3fv(p.texinfo, info);
      this.sprites = false;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.f32, 0, this.count * (STRIDE / 4));
    const user = this.userUsed ? this.userData : undefined;
    if (user) {
      this.userBuffer ??= this.createUserBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.userBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, user, 0, this.count * 2);
      gl.enableVertexAttribArray(USER_LOC);
    } else if (this.shader)
      gl.vertexAttrib2f(USER_LOC, 0, 0);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    if (user) {
      gl.disableVertexAttribArray(USER_LOC);
      user.fill(0, 0, this.count * 2);
      this.userUsed = false;
    }
    this.submitted++;
    this.count = 0;
    this.unitCount = 0;
    this.armed = false;
  }
  createUserBuffer() {
    const gl = this.gl;
    const b = gl.createBuffer();
    if (!b)
      throw new Error("WebGL2: could not create instance buffer");
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, this.capacity * 8, gl.DYNAMIC_DRAW);
    gl.vertexAttribPointer(USER_LOC, 2, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(USER_LOC, 1);
    return b;
  }
  syncView(p) {
    if (p.w === this.viewW && p.h === this.viewH)
      return;
    this.gl.uniform2f(p.view, this.viewW, this.viewH);
    p.w = this.viewW;
    p.h = this.viewH;
  }
  syncUniforms(shader, p) {
    const gl = this.gl;
    for (const [name, value] of shader.uniforms) {
      const slot = slotFor(gl, p, name);
      if (slot.loc === null)
        continue;
      const loc = slot.loc;
      if (typeof value === "number")
        gl.uniform1f(loc, value);
      else if (isArrayValue(slot, value)) {
        const per = floatsPer(gl, slot.type);
        if (per === 1)
          gl.uniform1fv(loc, value);
        else if (per === 2)
          gl.uniform2fv(loc, value);
        else if (per === 3)
          gl.uniform3fv(loc, value);
        else if (per === 4)
          gl.uniform4fv(loc, value);
      } else if (value.length === 2)
        gl.uniform2f(loc, value[0], value[1]);
      else if (value.length === 3)
        gl.uniform3f(loc, value[0], value[1], value[2]);
      else
        gl.uniform4f(loc, value[0], value[1], value[2], value[3]);
    }
    for (const [name, { source, smooth }] of shader.textures) {
      const slot = slotFor(gl, p, name);
      if (slot.loc === null || slot.unit < 0 || source === this.target)
        continue;
      const t = this.texture(source);
      gl.activeTexture(gl.TEXTURE0 + slot.unit);
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.bindSampler(slot.unit, this.samplerFor(t.tex, smooth));
    }
  }
  custom(shader) {
    let p = this.customs.get(shader);
    if (p)
      return p;
    const gl = this.gl;
    const program = link(gl, CUSTOM_VERT, `${CUSTOM_FRAG_HEADER}#line 1
${shader.source}
${FRAG_MAIN}`, "custom shader");
    gl.useProgram(program);
    gl.uniform1iv(gl.getUniformLocation(program, "u_tex"), Array.from({ length: UNITS }, (_, i) => i));
    p = { ...batchProgram(gl, program), slots: this.slotsOf(program) };
    this.customs.set(shader, p);
    return p;
  }
  slotsOf(program) {
    try {
      return customSlots(this.gl, program);
    } catch (e) {
      this.gl.useProgram(this.active.program);
      this.gl.deleteProgram(program);
      throw e;
    }
  }
  texture(src) {
    const hit = this.textures.get(src);
    if (hit)
      return hit;
    if (src instanceof RenderTarget)
      return this.targetStore(src).cached;
    if (src instanceof CompressedTexture)
      return this.uploadCompressed(src);
    const w = "naturalWidth" in src ? src.naturalWidth : src.width;
    const h = "naturalHeight" in src ? src.naturalHeight : src.height;
    if (w === 0 || h === 0)
      return this.white;
    const b = this.borrow(src);
    if (b) {
      const cached = b.flipY ? { tex: b.texture, iw: 1 / b.width, ih: -1 / b.height, v0: 1, borrowed: true } : { tex: b.texture, iw: 1 / b.width, ih: 1 / b.height, v0: 0, borrowed: true };
      this.textures.set(src, cached);
      return cached;
    }
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex)
      throw new Error("WebGL2: could not create texture");
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !isStraight(src));
    const format = this.linearOut && !isData(src) ? gl.SRGB8_ALPHA8 : gl.RGBA;
    gl.texImage2D(gl.TEXTURE_2D, 0, format, gl.RGBA, gl.UNSIGNED_BYTE, src);
    this.wrap();
    if (this.mipmaps) {
      gl.generateMipmap(gl.TEXTURE_2D);
      this.mipped.add(tex);
    }
    const cached = { tex, iw: 1 / w, ih: 1 / h, v0: 0 };
    this.textures.set(src, cached);
    return cached;
  }
  compressedGl() {
    if (this.gpuFormats)
      return this.gpuFormats;
    const gl = this.gl;
    const m = new Map;
    if (gl.getExtension("EXT_texture_compression_bptc"))
      m.set("bc7", { unorm: 36492, srgb: 36493 });
    if (gl.getExtension("WEBGL_compressed_texture_etc"))
      m.set("etc2", { unorm: 37496, srgb: 37497 });
    if (gl.getExtension("WEBGL_compressed_texture_astc"))
      m.set("astc4x4", { unorm: 37808, srgb: 37840 });
    this.gpuFormats = m;
    return m;
  }
  get compressedFormats() {
    return new Set(this.compressedGl().keys());
  }
  uploadCompressed(src) {
    const formats = this.compressedGl().get(src.format);
    if (!formats)
      throw new Error(`spryte: this GPU can't decode ${src.format}; check draw.compressedFormats before loading it`);
    if (import.meta.env?.DEV && !src.premultiplied && !isStraight(src))
      console.warn("spryte: compressed texture wasn't premultiplied when encoded, so its edges blend too bright; encode with premultiplied alpha");
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex)
      throw new Error("WebGL2: could not create texture");
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const format = this.linearOut && !isData(src) ? formats.srgb : formats.unorm;
    src.levels.forEach((level, i) => {
      gl.compressedTexImage2D(gl.TEXTURE_2D, i, format, Math.max(1, src.width >> i), Math.max(1, src.height >> i), 0, level);
    });
    this.wrap();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, src.levels.length - 1);
    if (src.levels.length > 1)
      this.mipped.add(tex);
    const cached = { tex, iw: 1 / src.width, ih: 1 / src.height, v0: 0 };
    this.textures.set(src, cached);
    return cached;
  }
  forgetBorrowed() {
    for (const [src, cached] of this.textures)
      if (cached.borrowed)
        this.textures.delete(src);
    if (this.last?.borrowed) {
      this.lastSrc = null;
      this.last = undefined;
    }
  }
  borrow(_src) {
    return null;
  }
  wrap() {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  samplerFor(tex, smooth) {
    if (!smooth)
      return this.nearest;
    return tex && this.mipped.has(tex) ? this.trilinear : this.linear;
  }
  applyBlend() {
    const gl = this.gl;
    const b = this.blend;
    if (b === "add")
      gl.blendFunc(gl.ONE, gl.ONE);
    else if (b === "multiply")
      gl.blendFunc(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA);
    else if (b === "screen")
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    else if (b === "erase")
      gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    else if (b === "mask")
      gl.blendFunc(gl.ZERO, gl.SRC_ALPHA);
    else
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
}
function bytes(color) {
  return (color & 255) << 24 | (color >>> 8 & 255) << 16 | (color >>> 16 & 255) << 8 | color >>> 24;
}
function sampler(gl, min, mag = min) {
  const s = gl.createSampler();
  if (!s)
    throw new Error("WebGL2: could not create sampler");
  gl.samplerParameteri(s, gl.TEXTURE_MIN_FILTER, min);
  gl.samplerParameteri(s, gl.TEXTURE_MAG_FILTER, mag);
  gl.samplerParameteri(s, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.samplerParameteri(s, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return s;
}
function batchProgram(gl, program) {
  const at = (name) => gl.getUniformLocation(program, name);
  return {
    program,
    view: at("u_view"),
    w: -1,
    h: -1,
    linear: at("u_linear"),
    mt: at("u_mt"),
    snapok: at("u_snapok"),
    texinfo: at("u_texinfo[0]")
  };
}
function link(gl, vs, fs, label = "WebGL2") {
  const pre = prelude(linearContexts.has(gl));
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    if (!shader)
      throw new Error("WebGL2: could not create shader");
    gl.shaderSource(shader, source.replace(/^(\s*#version[^\n]*\n)/, `$1${pre}`));
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(`spryte: ${label} failed to compile:
${log}`);
    }
    return shader;
  };
  const vertex = compile(gl.VERTEX_SHADER, vs);
  let fragment;
  try {
    fragment = compile(gl.FRAGMENT_SHADER, fs);
  } catch (e) {
    gl.deleteShader(vertex);
    throw e;
  }
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(`spryte: ${label} failed to link:
${log}`);
  }
  return program;
}

// vendor/spryte-dist/renderer.js
function createRenderer(canvas, options = {}) {
  const choice = options.backend ?? "auto";
  if (choice !== "2d") {
    const gl = canvas.getContext("webgl2", {
      alpha: options.transparent ?? false,
      antialias: false,
      premultipliedAlpha: true,
      powerPreference: "high-performance"
    });
    if (gl && options.blendSpace === "linear")
      linearContexts.add(gl);
    if (gl)
      return new Draw(new WebGL2Backend(gl, options.mipmaps), options.smooth ?? true);
    if (choice === "webgl2")
      throw new Error('spryte: WebGL2 is unavailable in this browser (use backend: "auto" to fall back to Canvas 2D)');
  }
  const ctx = canvas.getContext("2d", { alpha: options.transparent ?? false });
  if (!ctx)
    throw new Error("spryte: no WebGL2 or Canvas 2D context available (is the canvas already using another context type?)");
  const draw = new Draw(pending(ctx), options.smooth ?? true);
  draw.ready = Promise.resolve().then(() => (init_canvas2d(), {})).then((m) => draw.setBackend(new Canvas2DBackend(ctx)), (cause) => {
    throw new Error("spryte: the Canvas 2D fallback failed to load", { cause });
  });
  return draw;
}
function pending(ctx) {
  const noop = () => {};
  return {
    kind: "2d",
    raw: { kind: "2d", ctx },
    begin: noop,
    quad: noop,
    path: noop,
    mesh: noop,
    quads: noop,
    copies: noop,
    setBlend: noop,
    setClip: noop,
    end: noop,
    resize: noop,
    invalidate: noop,
    setTarget: noop,
    setShader: noop,
    disposeTarget: noop,
    dispose: noop
  };
}
// vendor/spryte-dist/shapes.js
init_color();
function polyline(draw, points, width, color, closed = false, count = points.length >> 1) {
  if (width > 0)
    path(draw, points, count, closed, width, color);
}
function ring(draw, x, y, radius, width, color) {
  if (radius <= 0 || width <= 0)
    return;
  const steps = arcSteps(draw, radius, Math.PI * 2);
  const pts = scratch(steps * 2);
  for (let i = 0;i < steps; i++) {
    const a = i / steps * Math.PI * 2;
    pts[i * 2] = x + Math.cos(a) * radius;
    pts[i * 2 + 1] = y + Math.sin(a) * radius;
  }
  path(draw, pts, steps, true, width, color);
}
function path(draw, points, n, closed, width, color) {
  if (n < 2)
    return;
  const m = draw.m;
  const aa = 1 / (draw.renderScale * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1);
  draw.quads++;
  draw.backend.path(m, points, n, closed, width, draw.withAlpha(toRGBA(color), 1), aa, ShapeBuffer);
}
function arcSteps(draw, radius, angle) {
  const m = draw.m;
  const device = radius * Math.hypot(m[0], m[1]) * draw.renderScale;
  return Math.max(2, Math.min(256, Math.ceil(device * angle / 4)));
}
var points = new Float32Array(64);
function scratch(n) {
  if (points.length < n)
    points = new Float32Array(2 ** Math.ceil(Math.log2(n)));
  return points;
}
var MITER = 4;

class ShapeBuffer {
  data = new ArrayBuffer(1 << 16);
  f32 = new Float32Array(this.data);
  u32 = new Uint32Array(this.data);
  indices = new Uint32Array(1 << 14);
  count = 0;
  icount = 0;
  m = [1, 0, 0, 1, 0, 0];
  color = 0;
  xs = new Float64Array(64);
  ys = new Float64Array(64);
  nx = new Float64Array(64);
  ny = new Float64Array(64);
  ix = new Float64Array(64);
  iy = new Float64Array(64);
  add(m, points, n, closed, width, color, aa) {
    this.m = m;
    this.color = color;
    n = this.load(points, n, closed || width === 0);
    if (width === 0)
      this.fill(n, aa);
    else
      this.stroke(n, closed, width, aa);
  }
  load(points, n, closed) {
    if (this.xs.length < n) {
      const size = 2 ** Math.ceil(Math.log2(n));
      this.xs = new Float64Array(size);
      this.ys = new Float64Array(size);
      this.nx = new Float64Array(size);
      this.ny = new Float64Array(size);
      this.ix = new Float64Array(size);
      this.iy = new Float64Array(size);
    }
    let k = 0;
    for (let i = 0;i < n; i++) {
      const x = points[i * 2];
      const y = points[i * 2 + 1];
      if (k > 0 && x === this.xs[k - 1] && y === this.ys[k - 1])
        continue;
      this.xs[k] = x;
      this.ys[k] = y;
      k++;
    }
    if (closed && k > 1 && this.xs[0] === this.xs[k - 1] && this.ys[0] === this.ys[k - 1])
      k--;
    return k;
  }
  normals(n, closed) {
    const { xs, ys, nx, ny } = this;
    for (let i = 0;i < n; i++) {
      const p = i > 0 ? i - 1 : closed ? n - 1 : i;
      const q = i < n - 1 ? i + 1 : closed ? 0 : i;
      let ax = ys[p] - ys[i];
      let ay = xs[i] - xs[p];
      let bx = ys[i] - ys[q];
      let by = xs[q] - xs[i];
      const la = Math.sqrt(ax * ax + ay * ay);
      const lb = Math.sqrt(bx * bx + by * by);
      if (la > 0) {
        ax /= la;
        ay /= la;
      }
      if (lb > 0) {
        bx /= lb;
        by /= lb;
      }
      if (la === 0) {
        ax = bx;
        ay = by;
      } else if (lb === 0) {
        bx = ax;
        by = ay;
      }
      let mx = ax + bx;
      let my = ay + by;
      const lm = Math.sqrt(mx * mx + my * my);
      if (lm < 0.000000001) {
        mx = ax;
        my = ay;
      } else {
        mx /= lm;
        my /= lm;
        const s = Math.min(MITER, 1 / Math.max(mx * ax + my * ay, 0.000000001));
        mx *= s;
        my *= s;
      }
      nx[i] = mx;
      ny[i] = my;
    }
  }
  fill(n, aa) {
    if (n < 3)
      return;
    const { xs, ys, nx, ny, ix, iy } = this;
    let area = 0;
    for (let i = 0, j = n - 1;i < n; j = i++)
      area += xs[j] * ys[i] - xs[i] * ys[j];
    if (area === 0)
      return;
    if (area < 0) {
      xs.subarray(0, n).reverse();
      ys.subarray(0, n).reverse();
    }
    this.normals(n, true);
    const h = aa / 2;
    const isConvex = convex(xs, ys, n);
    const base = this.reserve(2 * n, 3 * (n - 2) + 6 * n);
    for (let i = 0;i < n; i++) {
      ix[i] = xs[i] + nx[i] * h;
      iy[i] = ys[i] + ny[i] * h;
      this.vertex(ix[i], iy[i], 1);
    }
    for (let i = 0;i < n; i++)
      this.vertex(xs[i] - nx[i] * h, ys[i] - ny[i] * h, 0);
    if (isConvex)
      for (let i = 1;i + 1 < n; i++)
        this.tri(base, base + i, base + i + 1);
    else
      earClip(ix, iy, n, (a, b, c) => this.tri(base + a, base + b, base + c));
    for (let i = 0;i < n; i++) {
      const j = i === n - 1 ? 0 : i + 1;
      this.quad(base + i, base + n + i, base + j, base + n + j);
    }
  }
  stroke(n, closed, width, aa) {
    if (n < 2)
      return;
    if (closed && n < 3)
      closed = false;
    const { xs, ys, nx, ny } = this;
    this.normals(n, closed);
    const half = width / 2;
    const hi = Math.max(half - aa / 2, 0);
    const ho = half + aa / 2;
    const core = Math.min(1, width / aa);
    const segments = closed ? n : n - 1;
    const base = this.reserve(4 * n, 18 * segments);
    for (let i = 0;i < n; i++) {
      const x = xs[i];
      const y = ys[i];
      const ax = nx[i];
      const ay = ny[i];
      this.vertex(x + ax * ho, y + ay * ho, 0);
      this.vertex(x + ax * hi, y + ay * hi, core);
      this.vertex(x - ax * hi, y - ay * hi, core);
      this.vertex(x - ax * ho, y - ay * ho, 0);
    }
    for (let i = 0;i < segments; i++) {
      const a = base + i * 4;
      const b = base + (i === n - 1 ? 0 : i + 1) * 4;
      this.quad(a, a + 1, b, b + 1);
      this.quad(a + 1, a + 2, b + 1, b + 2);
      this.quad(a + 2, a + 3, b + 2, b + 3);
    }
  }
  reserve(v, i) {
    if ((this.count + v) * 24 > this.data.byteLength) {
      const old = this.f32;
      this.data = new ArrayBuffer(2 ** Math.ceil(Math.log2((this.count + v) * 24)));
      this.f32 = new Float32Array(this.data);
      this.u32 = new Uint32Array(this.data);
      this.f32.set(old.subarray(0, this.count * 6));
    }
    if (this.icount + i > this.indices.length) {
      const old = this.indices;
      this.indices = new Uint32Array(2 ** Math.ceil(Math.log2(this.icount + i)));
      this.indices.set(old.subarray(0, this.icount));
    }
    return this.count;
  }
  quad(a, b, c, d) {
    this.tri(a, b, c);
    this.tri(b, d, c);
  }
  tri(a, b, c) {
    const k = this.icount;
    this.indices[k] = a;
    this.indices[k + 1] = b;
    this.indices[k + 2] = c;
    this.icount = k + 3;
  }
  sprite(m, u0, v0, u1, v1, color, flash, unit) {
    const base = this.reserve(4, 6);
    const extra = 255 | Math.round(flash * 255) << 8 | unit << 16;
    const { f32, u32 } = this;
    for (let c = 0;c < 4; c++) {
      const cx = c & 1;
      const cy = c >> 1;
      const f = (base + c) * 6;
      f32[f] = m[0] * cx + m[2] * cy + m[4];
      f32[f + 1] = m[1] * cx + m[3] * cy + m[5];
      f32[f + 2] = cx ? u1 : u0;
      f32[f + 3] = cy ? v1 : v0;
      u32[f + 4] = color;
      u32[f + 5] = extra;
    }
    this.count += 4;
    this.quad(base, base + 1, base + 2, base + 3);
  }
  mesh(m, xy, uv, indices, icount, u0, v0, iu, iv, color, flash, unit) {
    const n = indices ? xy.length >> 1 : icount;
    const base = this.reserve(n, icount);
    const extra = 255 | Math.round(flash * 255) << 8 | unit << 16;
    const { f32, u32 } = this;
    for (let i = 0;i < n; i++) {
      const x = xy[i * 2];
      const y = xy[i * 2 + 1];
      const f = (base + i) * 6;
      f32[f] = m[0] * x + m[2] * y + m[4];
      f32[f + 1] = m[1] * x + m[3] * y + m[5];
      f32[f + 2] = u0 + uv[i * 2] * iu;
      f32[f + 3] = v0 + uv[i * 2 + 1] * iv;
      u32[f + 4] = color;
      u32[f + 5] = extra;
    }
    this.count += n;
    const k = this.icount;
    for (let i = 0;i < icount; i++) {
      const v = indices ? indices[i] : i;
      if (!(v >= 0 && v < n))
        throw new Error(`spryte: mesh index ${v} is out of range (${n} vertices)`);
      this.indices[k + i] = base + v;
    }
    this.icount = k + icount;
  }
  vertex(x, y, coverage) {
    const m = this.m;
    const f = this.count * 6;
    this.f32[f] = m[0] * x + m[2] * y + m[4];
    this.f32[f + 1] = m[1] * x + m[3] * y + m[5];
    this.f32[f + 2] = 0;
    this.f32[f + 3] = 0;
    this.u32[f + 4] = this.color;
    this.u32[f + 5] = Math.round(coverage * 255) | 255 << 16;
    this.count++;
  }
}
function convex(xs, ys, n) {
  for (let i = 0;i < n; i++)
    if (cross(xs, ys, i, (i + 1) % n, (i + 2) % n) < 0)
      return false;
  return true;
}
var INDICES = [];
function earClip(xs, ys, n, tri) {
  const idx = INDICES;
  idx.length = 0;
  for (let k = 0;k < n; k++)
    idx.push(k);
  let guard = 0;
  let i = 0;
  while (idx.length > 3 && guard < idx.length) {
    const len = idx.length;
    const a = idx[(i + len - 1) % len];
    const b = idx[i % len];
    const c = idx[(i + 1) % len];
    if (isEar(xs, ys, idx, a, b, c)) {
      tri(a, b, c);
      idx.splice(i % len, 1);
      guard = 0;
    } else {
      i++;
      guard++;
    }
    i %= idx.length;
  }
  if (idx.length === 3)
    tri(idx[0], idx[1], idx[2]);
  else
    for (let k = 1;k + 1 < idx.length; k++)
      tri(idx[0], idx[k], idx[k + 1]);
}
function cross(xs, ys, a, b, c) {
  const ax = xs[a];
  const ay = ys[a];
  return (xs[b] - ax) * (ys[c] - ay) - (ys[b] - ay) * (xs[c] - ax);
}
function isEar(xs, ys, idx, a, b, c) {
  if (cross(xs, ys, a, b, c) <= 0)
    return false;
  for (const p of idx) {
    if (p === a || p === b || p === c)
      continue;
    if (cross(xs, ys, a, b, p) >= 0 && cross(xs, ys, b, c, p) >= 0 && cross(xs, ys, c, a, p) >= 0)
      return false;
  }
  return true;
}
// renderers.ts
function makeCanvas2(w, h, paint) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  paint(cv.getContext("2d"));
  return cv;
}
var shadowSprite = () => makeCanvas2(128, 64, (c) => {
  c.fillStyle = "#000";
  c.beginPath();
  c.ellipse(64, 32, 62, 30, 0, 0, Math.PI * 2);
  c.fill();
});
var domeSprite = () => makeCanvas2(256, 256, (c) => {
  const g = c.createRadialGradient(128, 128, 128 * 0.55, 128, 128, 128);
  g.addColorStop(0, "rgba(125,211,252,0)");
  g.addColorStop(0.82, "rgba(125,211,252,0.12)");
  g.addColorStop(1, "rgba(147,197,253,0.55)");
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
});
var glowSprite = () => makeCanvas2(128, 128, (c) => {
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,240,200,1)");
  g.addColorStop(0.35, "rgba(255,180,80,0.55)");
  g.addColorStop(1, "rgba(255,140,40,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
});
var scorchSprite = () => makeCanvas2(128, 128, (c) => {
  const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, "rgba(0,0,0,0.55)");
  g.addColorStop(0.7, "rgba(0,0,0,0.38)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
});
function makeCachedArt() {
  return { shadow: shadowSprite(), dome: domeSprite(), glow: glowSprite(), scorch: scorchSprite() };
}
var ellipsePts = (sx, sy, rx, ry, segs = 28) => {
  const pts = [];
  for (let i = 0;i < segs; i++) {
    const a = i / segs * Math.PI * 2;
    pts.push(sx + Math.cos(a) * rx, sy + Math.sin(a) * ry);
  }
  return pts;
};
async function makeSpryteRenderer(canvas, bg, store, art) {
  const draw = createRenderer(canvas, { smooth: true });
  draw.resize(VIEW_W, VIEW_H);
  await draw.ready;
  const backend = draw.kind;
  return {
    name: "spryte",
    backend,
    canvas,
    draw(frame) {
      draw.begin(null, VIEW_W, VIEW_H, 1);
      draw.alpha = 1;
      draw.sprite(bg, 0, 0, { origin: [0, 0] });
      for (const sc of frame.scorches) {
        draw.sprite(art.scorch, sc.sx, sc.sy, {
          origin: [0.5, 0.5],
          scaleX: sc.rx * 2 / 128,
          scaleY: sc.ry * 2 / 128,
          alpha: 0.8
        });
      }
      for (const e of frame.entities) {
        if (e.shadow) {
          draw.sprite(art.shadow, e.shadow.sx, e.shadow.sy, {
            origin: [0.5, 0.5],
            scaleX: e.shadow.rx * 2 / 128,
            scaleY: e.shadow.ry * 2 / 64,
            alpha: 0.4
          });
        }
        if (e.sprite) {
          const img = store.img(e.sprite.key);
          if (img) {
            draw.sprite(img, e.sprite.sx, e.sprite.topY, {
              origin: [0.5, 0],
              scaleX: e.sprite.w / img.naturalWidth,
              scaleY: e.sprite.h / img.naturalHeight,
              flipX: e.sprite.flip,
              alpha: e.sprite.alpha
            });
          }
        } else if (e.glyph) {
          draw.alpha = 0.95;
          draw.circle(e.glyph.sx, e.glyph.sy, e.glyph.r, e.glyph.color);
          draw.alpha = 1;
        }
        if (e.dome) {
          const d = e.dome;
          draw.sprite(art.dome, d.cx, d.cy, {
            origin: [0.5, 0.5],
            scaleX: d.r * 2 / 256,
            scaleY: d.r * 2 / 256,
            alpha: d.fillAlpha
          });
          draw.alpha = d.strokeAlpha;
          ring(draw, d.cx, d.cy, d.r, 1.6, "#7dd3fc");
          draw.alpha = 1;
        }
        if (e.ring) {
          draw.alpha = e.ring.alpha;
          if (e.ring.dashed) {
            const segs = 28;
            for (let arc = 0;arc < 4; arc++) {
              const pts = [];
              for (let i = 0;i <= segs / 4; i++) {
                const a = (arc * (segs / 4 + 2) + i) / segs * Math.PI * 2;
                pts.push(e.ring.sx + Math.cos(a) * e.ring.rx, e.ring.sy + Math.sin(a) * e.ring.ry);
              }
              polyline(draw, pts, e.ring.width, e.ring.color, false);
            }
          } else {
            polyline(draw, ellipsePts(e.ring.sx, e.ring.sy, e.ring.rx, e.ring.ry), e.ring.width, e.ring.color, true);
          }
          draw.alpha = 1;
        }
        for (const b of e.bars) {
          draw.rect(b.x, b.y, b.w, 3, "rgba(0,0,0,0.6)");
          draw.rect(b.x, b.y, b.w * b.frac, 3, b.color);
        }
      }
      draw.blend("add");
      for (const tr of frame.tracers) {
        if (tr.kind === "slug") {
          draw.alpha = tr.alpha;
          draw.line(tr.x1, tr.y1, tr.x2, tr.y2, Math.max(1, 1.5 * 1.4 * tr.lwF), tr.color);
        } else {
          for (const [wd, al, col] of [[3.4, 0.25, tr.color], [1.8, 0.75, tr.color], [0.8, 0.95, "#ffffff"]]) {
            draw.alpha = tr.alpha * al;
            draw.line(tr.x1, tr.y1, tr.x2, tr.y2, Math.max(0.6, 1.5 * wd * 0.5 * tr.lwF), col);
          }
        }
      }
      draw.alpha = 1;
      for (const sh of frame.shells) {
        draw.sprite(art.glow, sh.sx, sh.sy, { origin: [0.5, 0.5], scaleX: sh.r * 6 / 128, scaleY: sh.r * 6 / 128, alpha: sh.alpha });
        draw.circle(sh.sx, sh.sy, sh.r, "#fff3d6");
      }
      for (const fl of frame.flashes) {
        draw.sprite(art.glow, fl.sx, fl.sy, { origin: [0.5, 0.5], scaleX: fl.r * 2 / 128, scaleY: fl.r * 2 / 128, alpha: fl.alpha });
      }
      for (const bl of frame.blooms) {
        draw.sprite(art.glow, bl.sx, bl.sy, { origin: [0.5, 0.5], scaleX: bl.r * 2 / 128, scaleY: bl.r * 2 / 128, alpha: bl.alpha });
      }
      draw.blend("normal");
      draw.end();
    }
  };
}

// phone.ts
var MEASURE_S = 30;
var WARMUP_S = 2.5;
var CAP_STEPS = [100, 200, 300, 400, 600];
var PC_STEPS = [100, 200, 300, 400, 500, 600, 800, 1000];
var CAP_MEASURE_S = 10;
var PC_MEASURE_S = 12;
var CAP_FPS = 30;
var $ = (id) => document.getElementById(id);
var canvas = $("cv");
var chip = $("statusChip");
var startPanel = $("startPanel");
var capBtn = $("capBtn");
var pcBtn = $("pcBtn");
var loadNote = $("loadNote");
var median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 0;
};
var p95 = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))] ?? 0;
};
var r1 = (x) => Math.round(x * 10) / 10;
var r2 = (x) => Math.round(x * 100) / 100;
var hiddenCount = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden)
    hiddenCount++;
});
function setChip(s) {
  chip.textContent = s;
}
var nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
async function rollTo(f, tEnd, label) {
  const dt = 1 / 60;
  while (f.t < tEnd - 0.000000001) {
    const slice = Math.min(tEnd, f.t + 0.25);
    while (f.t < slice - 0.000000001)
      step(f, Math.min(dt, slice - f.t), false);
    setChip(`PRIMING ${label} — ${Math.round(f.t / tEnd * 100)}%`);
    if (f.t < tEnd - 0.000000001)
      await nextFrame();
  }
}
function measure(renderer, field, snap, store, label, seconds = MEASURE_S) {
  restore(field, snap);
  return new Promise((resolve) => {
    const cpu = [];
    const ents = [];
    let last = performance.now();
    let acc = 0;
    let warmEnd = 0;
    let winStart = 0;
    let frames = 0;
    let lastShown = -1;
    const loop = (now) => {
      let el = (now - last) / 1000;
      last = now;
      if (el > 0.25)
        el = 0.25;
      acc += el;
      while (acc >= 1 / 60) {
        step(field, 1 / 60, true);
        acc -= 1 / 60;
      }
      const frame = buildFrame(field, store);
      const t0 = performance.now();
      renderer.draw(frame);
      const cpuMs = performance.now() - t0;
      if (!winStart) {
        if (!warmEnd)
          warmEnd = now + WARMUP_S * 1000;
        if (now >= warmEnd) {
          winStart = now;
        }
      } else {
        frames++;
        cpu.push(cpuMs);
        ents.push(frame.entities.length);
        const elapsed = (now - winStart) / 1000;
        const left = Math.ceil(seconds - elapsed);
        if (left !== lastShown) {
          lastShown = left;
          setChip(`${label} — ${left}s`);
        }
        if (elapsed >= seconds) {
          const wallS = (now - winStart) / 1000;
          resolve({
            density: label.toLowerCase(),
            deliveredFps: r1(frames / wallS),
            frames,
            measuredSeconds: r1(wallS),
            frameCpuMedianMs: r2(median(cpu)),
            frameCpuP95Ms: r2(p95(cpu)),
            entitiesMedian: median(ents)
          });
          return;
        }
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
}
async function main() {
  const store = await loadImages();
  const art = makeCachedArt();
  const field = buildField("battle");
  const bg = bakeBackground(field);
  const renderer = await makeSpryteRenderer(canvas, bg, store, art);
  stepTo(field, 95, true);
  renderer.draw(buildFrame(field, store));
  capBtn.disabled = false;
  capBtn.textContent = "PHONE CAP — to 600";
  pcBtn.disabled = false;
  pcBtn.textContent = "PC LADDER — to 1000";
  loadNote.textContent = `Renderer ready (${renderer.backend}). Field loaded.`;
  const deviceInfo = () => ({
    userAgent: navigator.userAgent,
    screen: `${screen.width}×${screen.height}`,
    viewport: `${innerWidth}×${innerHeight}`,
    devicePixelRatio: window.devicePixelRatio,
    canvasBacking: `${canvas.width}×${canvas.height}`
  });
  async function keepAwake() {
    try {
      const wl = navigator.wakeLock;
      if (wl)
        await wl.request("screen").catch(() => {
          return;
        });
    } catch {}
  }
  function showResults(headlineHtml, detailHtml, full) {
    $("headline").innerHTML = headlineHtml;
    $("detail").innerHTML = detailHtml;
    $("jsonOut").textContent = JSON.stringify(full, null, 2);
    chip.classList.add("hidden");
    $("results").classList.remove("hidden");
    $("copyBtn").addEventListener("click", async () => {
      const btn = $("copyBtn");
      const text = JSON.stringify(full, null, 2);
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = "COPIED ✓ — paste it in chat";
      } catch {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand("copy");
          btn.textContent = "COPIED ✓ — paste it in chat";
        } catch {
          btn.textContent = "COPY FAILED — screenshot this screen";
        }
        ta.remove();
      }
    });
    $("againBtn").addEventListener("click", () => location.reload());
  }
  async function runStaircase(stepList, mode, benchName, measureS, stopBelowCap) {
    startPanel.classList.add("hidden");
    chip.classList.remove("hidden");
    await keepAwake();
    const steps = [];
    let rend = null;
    for (const target of stepList) {
      const f = await buildCountChunked(target, (built, total) => setChip(`BUILDING ${target} — ${built} / ${total}`));
      await nextFrame();
      if (!rend)
        rend = await makeSpryteRenderer(canvas, bakeBackground(f), store, art);
      await rollTo(f, 75, `${target}`);
      const res = await measure(rend, f, snapshot(f), store, `${target}`, measureS);
      steps.push({
        entities: target,
        drawnMedian: res.entitiesMedian,
        deliveredFps: res.deliveredFps,
        frames: res.frames,
        measuredSeconds: res.measuredSeconds,
        frameCpuMedianMs: res.frameCpuMedianMs,
        frameCpuP95Ms: res.frameCpuP95Ms
      });
      if (stopBelowCap && res.deliveredFps < CAP_FPS)
        break;
    }
    const held = steps.filter((s) => s.deliveredFps >= CAP_FPS);
    const cap = held.length ? held[held.length - 1].entities : null;
    const full = {
      bench: benchName,
      mode,
      when: new Date().toISOString(),
      device: deviceInfo(),
      renderer: renderer.name,
      backend: renderer.backend,
      screenInterruptions: hiddenCount,
      capApprox: cap,
      steps
    };
    const lines = steps.map((s) => `${s.entities} units → ${s.deliveredFps} fps`).join("<br>");
    showResults(cap !== null ? `CAP ≈ ${cap}` : `CAP ≈ under ${stepList[0]}`, `${lines}<br>Renderer: ${renderer.backend} · ${measureS}s per step, frames ÷ real time`, full);
  }
  capBtn.addEventListener("click", () => runStaircase(CAP_STEPS, "cap-test", "spryte-phone", CAP_MEASURE_S, false));
  pcBtn.addEventListener("click", () => runStaircase(PC_STEPS, "pc", "spryte-pc", PC_MEASURE_S, true));
}
main().catch((e) => {
  loadNote.textContent = `Error: ${e instanceof Error ? e.message : String(e)}`;
  capBtn.textContent = "ERROR";
  pcBtn.textContent = "ERROR";
});
