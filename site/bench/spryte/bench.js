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

// bench/spryte/vendor/spryte-dist/backend.js
function pixel(v) {
  return Math.floor(v + 0.5);
}

// bench/spryte/vendor/spryte-dist/color.js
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

// bench/spryte/vendor/spryte-dist/copies.js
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

// bench/spryte/vendor/spryte-dist/target.js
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

// bench/spryte/vendor/spryte-dist/ktx2.js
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

// bench/spryte/vendor/spryte-dist/canvas2d.js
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

// src/game/war/battle-scene-model.ts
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

// src/game/war/pov-projection.ts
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

// src/game/war/unit-sprites.ts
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

// src/game/turret-art.ts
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

// bench/spryte/field.ts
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
function buildField(density) {
  const scene = buildDemoScene(0);
  const cam = createPovCamera(0.75, 1.64);
  const rng = rngMake(scene.seed ^ 721077);
  const units = [];
  const turrets = [];
  if (density === "battle") {
    for (const u of scene.units)
      units.push(simUnitFrom(u));
    for (const tr of scene.turrets)
      turrets.push({ id: tr.id, side: tr.side, kind: sceneTurretKind(tr), x: tr.x, y: tr.y, hp01: 1, nextFireS: FIRE_FROM_S });
  } else {
    const jr = mulberry32(scene.seed ^ 24301);
    for (let k = 0;k < 20; k++) {
      const jx = (jr() - 0.5) * 0.6, jy = (jr() - 0.5) * 0.12;
      for (const u of scene.units) {
        const su = simUnitFrom(u, jx, jy, k % 5 * 2);
        su.id = `${u.id}x${k}`;
        units.push(su);
      }
      for (const tr of scene.turrets) {
        turrets.push({ id: `${tr.id}x${k}`, side: tr.side, kind: sceneTurretKind(tr), x: tr.x + jx, y: tr.y + jy, hp01: 1, nextFireS: FIRE_FROM_S });
      }
    }
  }
  for (const u of units) {
    u.phase = rngNext(rng) * Math.PI * 2;
    u.nextFireS = FIRE_FROM_S + rngNext(rng) * (FIRE_INTERVAL[u.kind] ?? 0.5);
  }
  return { scene, cam, units, turrets, tracers: [], shells: [], flashes: [], blooms: [], scorches: [], rng, t: 0, density };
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
// bench/spryte/vendor/spryte-dist/draw.js
init_color();
init_copies();

// bench/spryte/vendor/spryte-dist/layer.js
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

// bench/spryte/vendor/spryte-dist/linear.js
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

// bench/spryte/vendor/spryte-dist/shader.js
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

// bench/spryte/vendor/spryte-dist/draw.js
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

// bench/spryte/vendor/spryte-dist/webgl2.js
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

// bench/spryte/vendor/spryte-dist/renderer.js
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
// bench/spryte/vendor/spryte-dist/shapes.js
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
// bench/spryte/renderers.ts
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
function makeCanvasRenderer(canvas, bg, store, art) {
  const c = canvas.getContext("2d");
  return {
    name: "current",
    backend: "canvas2d",
    canvas,
    draw(frame) {
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      c.drawImage(bg, 0, 0);
      for (const sc of frame.scorches) {
        c.save();
        c.globalAlpha = 0.8;
        c.drawImage(art.scorch, sc.sx - sc.rx, sc.sy - sc.ry, sc.rx * 2, sc.ry * 2);
        c.restore();
      }
      for (const e of frame.entities) {
        if (e.shadow) {
          c.save();
          c.fillStyle = "rgba(0,0,0,0.4)";
          c.beginPath();
          c.ellipse(e.shadow.sx, e.shadow.sy, e.shadow.rx, e.shadow.ry, 0, 0, Math.PI * 2);
          c.fill();
          c.restore();
        }
        if (e.sprite) {
          const img = store.img(e.sprite.key);
          if (img) {
            c.save();
            c.globalAlpha = e.sprite.alpha;
            if (e.sprite.flip) {
              c.translate(e.sprite.sx, 0);
              c.scale(-1, 1);
              c.drawImage(img, -e.sprite.w / 2, e.sprite.topY, e.sprite.w, e.sprite.h);
            } else {
              c.drawImage(img, e.sprite.sx - e.sprite.w / 2, e.sprite.topY, e.sprite.w, e.sprite.h);
            }
            c.restore();
          }
        } else if (e.glyph) {
          c.save();
          c.globalAlpha = 0.95;
          c.fillStyle = e.glyph.color;
          c.beginPath();
          c.arc(e.glyph.sx, e.glyph.sy, e.glyph.r, 0, Math.PI * 2);
          c.fill();
          c.restore();
        }
        if (e.dome) {
          const d = e.dome;
          c.save();
          c.globalAlpha = d.fillAlpha;
          const sg = c.createRadialGradient(d.cx, d.cy, d.r * 0.55, d.cx, d.cy, d.r);
          sg.addColorStop(0, "rgba(125,211,252,0)");
          sg.addColorStop(0.82, "rgba(125,211,252,0.12)");
          sg.addColorStop(1, "rgba(147,197,253,0.55)");
          c.fillStyle = sg;
          c.beginPath();
          c.arc(d.cx, d.cy, d.r, 0, Math.PI * 2);
          c.fill();
          c.globalAlpha = d.strokeAlpha;
          c.strokeStyle = "#7dd3fc";
          c.lineWidth = 1.6;
          c.beginPath();
          c.arc(d.cx, d.cy, d.r, 0, Math.PI * 2);
          c.stroke();
          c.restore();
        }
        if (e.ring) {
          c.save();
          c.globalAlpha = e.ring.alpha;
          c.strokeStyle = e.ring.color;
          c.lineWidth = e.ring.width;
          if (e.ring.dashed)
            c.setLineDash([4, 4]);
          c.beginPath();
          c.ellipse(e.ring.sx, e.ring.sy, e.ring.rx, e.ring.ry, 0, 0, Math.PI * 2);
          c.stroke();
          c.restore();
        }
        for (const b of e.bars) {
          c.fillStyle = "rgba(0,0,0,0.6)";
          c.fillRect(b.x, b.y, b.w, 3);
          c.fillStyle = b.color;
          c.fillRect(b.x, b.y, b.w * b.frac, 3);
        }
      }
      c.save();
      c.globalCompositeOperation = "lighter";
      for (const tr of frame.tracers) {
        if (tr.kind === "slug") {
          c.save();
          c.strokeStyle = tr.color;
          c.globalAlpha = tr.alpha;
          c.lineWidth = Math.max(1, 1.5 * 1.4 * tr.lwF);
          c.lineCap = "round";
          c.beginPath();
          c.moveTo(tr.x1, tr.y1);
          c.lineTo(tr.x2, tr.y2);
          c.stroke();
          c.restore();
        } else {
          for (const [wd, al, col] of [[3.4, 0.25, tr.color], [1.8, 0.75, tr.color], [0.8, 0.95, "#ffffff"]]) {
            c.save();
            c.strokeStyle = col;
            c.globalAlpha = tr.alpha * al;
            c.lineWidth = Math.max(0.6, 1.5 * wd * 0.5 * tr.lwF);
            c.beginPath();
            c.moveTo(tr.x1, tr.y1);
            c.lineTo(tr.x2, tr.y2);
            c.stroke();
            c.restore();
          }
        }
      }
      for (const sh of frame.shells) {
        c.save();
        c.globalAlpha = sh.alpha;
        c.drawImage(art.glow, sh.sx - sh.r * 3, sh.sy - sh.r * 3, sh.r * 6, sh.r * 6);
        c.globalAlpha = 1;
        c.fillStyle = "#fff3d6";
        c.beginPath();
        c.arc(sh.sx, sh.sy, sh.r, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      for (const fl of frame.flashes) {
        c.save();
        c.globalAlpha = fl.alpha;
        c.drawImage(art.glow, fl.sx - fl.r, fl.sy - fl.r, fl.r * 2, fl.r * 2);
        c.restore();
      }
      for (const bl of frame.blooms) {
        c.save();
        c.globalAlpha = bl.alpha;
        c.drawImage(art.glow, bl.sx - bl.r, bl.sy - bl.r, bl.r * 2, bl.r * 2);
        c.restore();
      }
      c.restore();
    }
  };
}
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

// src/game/audio/comms-duck.ts
var COMMS_DUCK_LEVEL = 0.25;
var claims = 0;
var listeners = new Set;
function commsDuckFactor() {
  return claims > 0 ? COMMS_DUCK_LEVEL : 1;
}
function subscribeCommsDuck(fn) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// src/game/sound.ts
var MUTE_STORAGE_KEY = "unbound.muted.v1";
function readPersistedMute() {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(MUTE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}
function persistMute(muted) {
  try {
    if (typeof window !== "undefined")
      window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? "1" : "0");
  } catch {}
}
var extraResumes = new Set;
var unlockInstalled = false;
function installAudioUnlock() {
  if (unlockInstalled || typeof window === "undefined")
    return;
  unlockInstalled = true;
  const wake = () => {
    sound.start();
    for (const fn of extraResumes) {
      try {
        fn();
      } catch {}
    }
  };
  window.addEventListener("pointerdown", wake, { capture: true, passive: true });
  window.addEventListener("keydown", wake, { capture: true });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden)
      wake();
  });
}
var MASTER_LEVEL = 2;
var MASTER_DRIVE = 4;
function buildSpeakerMaster(c) {
  const input = c.createGain();
  input.gain.value = 1;
  const hp = c.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 55;
  const ls = c.createBiquadFilter();
  ls.type = "lowshelf";
  ls.frequency.value = 110;
  ls.gain.value = -5;
  const pk = c.createBiquadFilter();
  pk.type = "peaking";
  pk.frequency.value = 200;
  pk.Q.value = 0.9;
  pk.gain.value = 3;
  const hs = c.createBiquadFilter();
  hs.type = "highshelf";
  hs.frequency.value = 7000;
  hs.gain.value = -4;
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -24;
  comp.knee.value = 18;
  comp.ratio.value = 2.5;
  comp.attack.value = 0.004;
  comp.release.value = 0.26;
  const drive = c.createGain();
  drive.gain.value = MASTER_DRIVE;
  const lim = c.createDynamicsCompressor();
  lim.threshold.value = -1.5;
  lim.knee.value = 0;
  lim.ratio.value = 20;
  lim.attack.value = 0.001;
  lim.release.value = 0.15;
  const trim = c.createGain();
  trim.gain.value = 0.79;
  input.connect(hp);
  hp.connect(ls);
  ls.connect(pk);
  pk.connect(hs);
  hs.connect(comp);
  comp.connect(drive);
  drive.connect(lim);
  lim.connect(trim);
  trim.connect(c.destination);
  return { input, output: trim, postEq: comp, ceiling: lim };
}

class SoundManager {
  ctx = null;
  master = null;
  masterOut = null;
  masterCeiling = null;
  boomTap = null;
  muted = readPersistedMute();
  siren = null;
  battleBus = null;
  battleBusBase = 0.9;
  actionBus = null;
  duckCount = 0;
  muteListeners = new Set;
  start() {
    if (typeof window === "undefined")
      return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC)
        return;
      this.ctx = new AC;
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : MASTER_LEVEL;
      const chain = buildSpeakerMaster(this.ctx);
      this.master.connect(chain.input);
      this.masterOut = chain.output;
      this.masterCeiling = chain.ceiling;
    }
    installAudioUnlock();
    if (this.ctx.state === "suspended")
      this.ctx.resume();
  }
  tone(freq, { type = "sine", dur = 0.09, gain = 0.12, delay = 0, ramp = "exp", dest }) {
    if (!this.ctx || !this.master || this.muted)
      return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    if (ramp === "exp")
      g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    else
      g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(dest ?? this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
  click() {
    this.start();
    this.tone(660, { type: "triangle", dur: 0.06, gain: 0.15 });
  }
  ward() {
    this.start();
    this.tone(84, { type: "sine", dur: 0.24, gain: 0.17 });
    this.tone(168, { type: "sine", dur: 0.3, gain: 0.055, delay: 0.015 });
    this.tone(392, { type: "triangle", dur: 0.12, gain: 0.19, delay: 0.005 });
    this.tone(308, { type: "sine", dur: 0.2, gain: 0.16, delay: 0.012 });
  }
  tab() {
    this.start();
    this.tone(520, { type: "triangle", dur: 0.09, gain: 0.15, ramp: "lin" });
    this.tone(780, { type: "sine", dur: 0.1, gain: 0.1, delay: 0.035 });
  }
  launch() {
    this.start();
    this.tone(300, { type: "sawtooth", dur: 0.28, gain: 0.11, ramp: "lin" });
    this.tone(150, { type: "sine", dur: 0.3, gain: 0.14 });
    this.tone(880, { type: "triangle", dur: 0.08, gain: 0.09, delay: 0.12 });
  }
  success() {
    this.start();
    this.tone(660, { type: "triangle", dur: 0.1, gain: 0.15 });
    this.tone(880, { type: "triangle", dur: 0.12, gain: 0.13, delay: 0.09 });
    this.tone(1100, { type: "sine", dur: 0.16, gain: 0.09, delay: 0.18 });
  }
  deploy() {
    this.start();
    this.tone(440, { type: "sawtooth", dur: 0.12, gain: 0.1 });
    this.tone(660, { type: "triangle", dur: 0.12, gain: 0.13, delay: 0.05 });
    this.tone(990, { type: "triangle", dur: 0.2, gain: 0.15, delay: 0.1 });
  }
  error() {
    this.start();
    this.tone(220, { type: "square", dur: 0.12, gain: 0.11 });
    this.tone(180, { type: "square", dur: 0.16, gain: 0.11, delay: 0.1 });
  }
  purify() {
    this.start();
    this.tone(520, { type: "sine", dur: 0.14, gain: 0.12 });
    this.tone(700, { type: "sine", dur: 0.2, gain: 0.11, delay: 0.08 });
  }
  chime() {
    this.start();
    this.tone(880, { type: "sine", dur: 0.16, gain: 0.15 });
    this.tone(1174.66, { type: "sine", dur: 0.22, gain: 0.13, delay: 0.11 });
  }
  announceStats = { dinged: 0, ticked: 0, mutedDrops: 0, lastAt: 0 };
  audioUnlocked() {
    return !!this.ctx && this.ctx.state === "running";
  }
  ding() {
    if (this.muted) {
      this.announceStats.mutedDrops++;
      return;
    }
    this.announceStats.dinged++;
    this.announceStats.lastAt = Date.now();
    this.start();
    this.tone(1318.5, { type: "sine", dur: 0.16, gain: 0.15 });
    this.tone(1760, { type: "sine", dur: 0.24, gain: 0.12, delay: 0.1 });
  }
  tick() {
    if (this.muted) {
      this.announceStats.mutedDrops++;
      return;
    }
    this.announceStats.ticked++;
    this.announceStats.lastAt = Date.now();
    this.start();
    this.tone(1567.98, { type: "triangle", dur: 0.08, gain: 0.08 });
  }
  doorStats = { rung: 0, mutedDrops: 0, lastAt: 0 };
  doorPair(dest) {
    this.tone(659.25, { type: "triangle", dur: 0.22, gain: 0.16, dest });
    this.tone(523.25, { type: "triangle", dur: 0.36, gain: 0.14, delay: 0.13, dest });
  }
  doorDing() {
    if (this.muted) {
      this.doorStats.mutedDrops++;
      return;
    }
    this.doorStats.rung++;
    this.doorStats.lastAt = Date.now();
    this.start();
    this.doorPair();
  }
  doorBeacon = null;
  doorBeaconStart() {
    if (this.doorBeacon)
      return;
    this.start();
    if (!this.ctx || !this.master || this.muted)
      return;
    const gain = this.ctx.createGain();
    gain.gain.value = 1;
    gain.connect(this.master);
    const ring = () => {
      if (this.muted) {
        this.doorStats.mutedDrops++;
        return;
      }
      this.doorStats.rung++;
      this.doorStats.lastAt = Date.now();
      this.doorPair(gain);
    };
    ring();
    const timer = setInterval(ring, 1400);
    this.doorBeacon = { gain, timer };
  }
  doorBeaconStop() {
    const b = this.doorBeacon;
    this.doorBeacon = null;
    if (!b)
      return;
    clearInterval(b.timer);
    if (!this.ctx)
      return;
    try {
      const t = this.ctx.currentTime;
      b.gain.gain.setTargetAtTime(0.0001, t, 0.03);
      setTimeout(() => {
        try {
          b.gain.disconnect();
        } catch {}
      }, 250);
    } catch {}
  }
  get doorBeaconOn() {
    return this.doorBeacon !== null;
  }
  sirenStart() {
    if (this.siren)
      return;
    this.start();
    if (!this.ctx || !this.master || this.muted)
      return;
    const osc = this.ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = 750;
    const lfo = this.ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.6;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 320;
    const g = this.ctx.createGain();
    g.gain.value = 0.085;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    osc.connect(g);
    g.connect(this.master);
    osc.start();
    lfo.start();
    this.siren = { osc, lfo, gain: g };
  }
  sirenStop() {
    const s = this.siren;
    this.siren = null;
    if (!s || !this.ctx)
      return;
    try {
      const t = this.ctx.currentTime;
      s.gain.gain.setTargetAtTime(0.0001, t, 0.05);
      s.osc.stop(t + 0.3);
      s.lfo.stop(t + 0.3);
    } catch {}
  }
  get sirenOn() {
    return this.siren !== null;
  }
  prime() {
    this.start();
    this.click();
  }
  duck(on) {
    this.duckBed(on);
  }
  duckBed(on) {
    this.duckCount = Math.max(0, this.duckCount + (on ? 1 : -1));
    this.applyBusGains();
  }
  applyCommsDuck() {
    this.applyBusGains();
  }
  applyBusGains() {
    if (!this.ctx)
      return;
    const duck = commsDuckFactor();
    if (this.battleBus) {
      const bed = this.duckCount > 0 ? this.battleBusBase * 0.42 : this.battleBusBase;
      this.battleBus.gain.setTargetAtTime(bed * duck, this.ctx.currentTime, 0.06);
    }
    if (this.boomTap) {
      this.boomTap.gain.setTargetAtTime(duck, this.ctx.currentTime, 0.06);
    }
  }
  ensureActionBus() {
    this.start();
    if (!this.ctx || !this.master)
      return null;
    if (!this.actionBus) {
      const ctx = this.ctx;
      this.actionBus = ctx.createGain();
      this.actionBus.gain.value = 1;
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 100;
      const ls = ctx.createBiquadFilter();
      ls.type = "lowshelf";
      ls.frequency.value = 160;
      ls.gain.value = -6;
      const p1 = ctx.createBiquadFilter();
      p1.type = "peaking";
      p1.frequency.value = 320;
      p1.Q.value = 1;
      p1.gain.value = 5;
      const p2 = ctx.createBiquadFilter();
      p2.type = "peaking";
      p2.frequency.value = 500;
      p2.Q.value = 1.2;
      p2.gain.value = 3;
      this.actionBus.connect(hp);
      hp.connect(ls);
      ls.connect(p1);
      p1.connect(p2);
      p2.connect(this.master);
    }
    return this.actionBus;
  }
  toneFx(freq, { type = "sine", dur = 0.09, gain = 0.15, delay = 0, slideTo, lowpass }) {
    const bus = this.ensureActionBus();
    if (!this.ctx || !bus || this.muted)
      return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, freq), t);
    if (slideTo)
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + dur);
    let head = osc;
    if (lowpass) {
      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = lowpass;
      osc.connect(lp);
      head = lp;
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    head.connect(g);
    g.connect(bus);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }
  noiseFx({ dur = 0.06, gain = 0.12, delay = 0, filterType = "highpass", filterFreq = 2000, filterQ = 0.8, sweepTo }) {
    const bus = this.ensureActionBus();
    if (!this.ctx || !bus || this.muted)
      return;
    const t = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0;i < len; i++)
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(filterFreq, t);
    flt.Q.value = filterQ;
    if (sweepTo)
      flt.frequency.exponentialRampToValueAtTime(Math.max(10, sweepTo), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(bus);
    src.start(t);
  }
  toggleMute() {
    this.muted = !this.muted;
    persistMute(this.muted);
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : MASTER_LEVEL, this.ctx.currentTime, 0.02);
    }
    if (this.muted)
      this.sirenStop();
    if (this.muted)
      this.doorBeaconStop();
    for (const fn of this.muteListeners) {
      try {
        fn(this.muted);
      } catch {}
    }
    this.click();
    return this.muted;
  }
  onMuteChange(fn) {
    this.muteListeners.add(fn);
    return () => {
      this.muteListeners.delete(fn);
    };
  }
  getBoomTap() {
    this.start();
    if (!this.ctx || !this.masterCeiling)
      return null;
    if (!this.boomTap) {
      const tap = this.ctx.createGain();
      tap.gain.value = commsDuckFactor();
      tap.connect(this.masterCeiling);
      this.boomTap = tap;
    }
    return { ctx: this.ctx, tap: this.boomTap };
  }
  getBattleBus() {
    this.start();
    if (!this.ctx || !this.master)
      return null;
    if (!this.battleBus) {
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 12;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.24;
      comp.connect(this.master);
      const ctx = this.ctx;
      const ls = ctx.createBiquadFilter();
      ls.type = "lowshelf";
      ls.frequency.value = 110;
      ls.gain.value = -3;
      const p1 = ctx.createBiquadFilter();
      p1.type = "peaking";
      p1.frequency.value = 320;
      p1.Q.value = 1;
      p1.gain.value = 5;
      const p2 = ctx.createBiquadFilter();
      p2.type = "peaking";
      p2.frequency.value = 500;
      p2.Q.value = 1.2;
      p2.gain.value = 3;
      const hs = ctx.createBiquadFilter();
      hs.type = "highshelf";
      hs.frequency.value = 7000;
      hs.gain.value = -2;
      ls.connect(p1);
      p1.connect(p2);
      p2.connect(hs);
      hs.connect(comp);
      const bus = ctx.createGain();
      bus.gain.value = this.battleBusBase * commsDuckFactor();
      bus.connect(ls);
      this.battleBus = bus;
    }
    return { ctx: this.ctx, bus: this.battleBus };
  }
}
var sound = new SoundManager;
subscribeCommsDuck(() => sound.applyCommsDuck());

// src/game/audio/zoom-audio.ts
function zoomBusGain(band) {
  switch (band) {
    case 1:
      return 0;
    case 2:
      return 0.08;
    case 3:
      return 0.35;
    case 4:
      return 1;
  }
}
function zoomVirtualRadius(band) {
  switch (band) {
    case 1:
      return 0.3;
    case 2:
      return 0.35;
    case 3:
      return 0.8;
    case 4:
      return 0;
  }
}
function clampZoomBand(z) {
  if (!Number.isFinite(z))
    return 1;
  const b = Math.round(z);
  if (b <= 1)
    return 1;
  if (b >= 4)
    return 4;
  return b;
}

// src/game/audio/spatial.ts
function clampPan(p) {
  if (!Number.isFinite(p))
    return 0;
  return Math.min(1, Math.max(-1, p));
}
function panTopDown(dx, radius) {
  const r = Math.max(0.05, radius);
  return clampPan(dx / r);
}
function panBearing(relBearing) {
  return clampPan(Math.sin(relBearing));
}
function relBearing(ex, ey, l) {
  return Math.atan2(ey - l.y, ex - l.x) - (l.heading ?? 0);
}
function behindDull(rel) {
  const c = Math.cos(rel);
  return c >= 0 ? 1 : 1 + 0.3 * c;
}
function eventPan(ex, ey, l, radius) {
  if (l.heading === undefined)
    return panTopDown(ex - l.x, radius);
  return panBearing(relBearing(ex, ey, l));
}
function eventBehindDull(ex, ey, l) {
  if (l.heading === undefined)
    return 1;
  return behindDull(relBearing(ex, ey, l));
}
function mulberry322(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function jit(rng, center, spread) {
  return center * (1 + (rng() * 2 - 1) * spread);
}

// src/game/war/battle-sfx.ts
function blastGain(dist01, groundCam) {
  const d = Math.min(1.2, Math.max(0, dist01));
  let g = 0.9 * Math.exp(-2.6 * d);
  if (groundCam)
    g *= 1.3;
  return Math.min(1, Math.max(0, g));
}
function blastCutoff(dist01) {
  const d = Math.min(1.2, Math.max(0, dist01));
  return Math.round(9000 * Math.pow(280 / 9000, d));
}
var NEAR_CUTOFF_FLOOR = 16000;
function voiceCutoff(dist01) {
  const d = Math.min(1.2, Math.max(0, dist01));
  if (d < 0.45)
    return Math.max(blastCutoff(d), NEAR_CUTOFF_FLOOR);
  return blastCutoff(d);
}
function stingerForPhase(phase) {
  switch (phase) {
    case "touchdown":
      return "touchdown";
    case "contact":
      return "contact";
    case "weapons-free":
      return "weaponsFree";
    default:
      return null;
  }
}
var SFX_BASE = "/audio/sfx/";
var SFX_FILES = {
  bigNear: "boom-big-near.m4a",
  bigNearB: "boom-big-near-b.m4a",
  bigFar: "boom-big-far.m4a",
  smallNear: "boom-small-near.m4a",
  smallFar: "boom-small-far.m4a"
};
function explosionFile(big, dist01, variant) {
  const near = dist01 < 0.45;
  if (big)
    return near ? variant % 2 === 0 ? SFX_FILES.bigNear : SFX_FILES.bigNearB : SFX_FILES.bigFar;
  return near ? SFX_FILES.smallNear : SFX_FILES.smallFar;
}
var VOICE_FILES = {
  turretNear: "voice-turret-near.m4a",
  turretFar: "voice-turret-far.m4a",
  bulwarkNear: "voice-bulwark-near.m4a",
  bulwarkFar: "voice-bulwark-far.m4a",
  reaverNear: "voice-reaver-near.m4a",
  reaverFar: "voice-reaver-far.m4a",
  longeyeNear: "voice-longeye-near.m4a",
  longeyeFar: "voice-longeye-far.m4a",
  bankClose: "voice-bank-close.m4a",
  bankMid: "voice-bank-mid.m4a",
  bankFar: "voice-bank-far.m4a",
  trebuchetNear: "voice-trebuchet-near.m4a",
  trebuchetFar: "voice-trebuchet-far.m4a",
  streakClose: "voice-streak-close.m4a",
  streakFar: "voice-streak-far.m4a",
  streakPoolB: "voice-streak-pool-b.m4a",
  streakPoolC: "voice-streak-pool-c.m4a",
  streakPoolD: "voice-streak-pool-d.m4a",
  plasmaNear: "voice-plasma-near.m4a",
  plasmaFar: "voice-plasma-far.m4a",
  empLoop: "voice-emp-loop.m4a",
  gravitronLoop: "voice-gravitron-loop.m4a",
  bootsLoop: "voice-boots-loop.m4a"
};
function voiceFile(voice, dist01) {
  const d = Math.min(1.2, Math.max(0, dist01));
  switch (voice) {
    case "bank":
      return d < 0.33 ? VOICE_FILES.bankClose : d < 0.66 ? VOICE_FILES.bankMid : VOICE_FILES.bankFar;
    case "turret":
      return d < 0.45 ? VOICE_FILES.turretNear : VOICE_FILES.turretFar;
    case "bulwark":
      return d < 0.45 ? VOICE_FILES.bulwarkNear : VOICE_FILES.bulwarkFar;
    case "reaver":
      return d < 0.45 ? VOICE_FILES.reaverNear : VOICE_FILES.reaverFar;
    case "longeye":
      return d < 0.45 ? VOICE_FILES.longeyeNear : VOICE_FILES.longeyeFar;
    case "plasma":
      return d < 0.45 ? VOICE_FILES.plasmaNear : VOICE_FILES.plasmaFar;
    case "trebuchet":
      return d < 0.45 ? VOICE_FILES.trebuchetNear : VOICE_FILES.trebuchetFar;
  }
}
var PLASMA_FLOOR = 0.16;
function plasmaGain(dist01, groundCam) {
  return Math.max(blastGain(dist01, groundCam), groundCam ? PLASMA_FLOOR * 1.4 : PLASMA_FLOOR);
}
function shotJitterMs(seed) {
  return Math.floor(mulberry322(seed)() * 150);
}
var VOICE_TUNING = {
  turret: { gain: 0.62, minGapMs: 160, cap: 3 },
  bulwark: { gain: 0.55, minGapMs: 75, cap: 4 },
  reaver: { gain: 0.5, minGapMs: 75, cap: 4 },
  longeye: { gain: 0.72, minGapMs: 115, cap: 4 },
  plasma: { gain: 0.92, minGapMs: 950, cap: 2 },
  trebuchet: { gain: 0.8, minGapMs: 700, cap: 2 },
  bank: { gain: 0.8, minGapMs: 950, cap: 2 }
};
function fireDull(dist01) {
  const d = Math.min(1, Math.max(0, dist01));
  return 1 - 0.65 * d;
}
function impactParams(dist01, ground, seed) {
  const d = Math.min(1.2, Math.max(0, dist01));
  const rng = mulberry322(seed);
  return {
    gain: blastGain(d, ground),
    cutoff: Math.max(500, blastCutoff(d)),
    detune: [0.97 + rng() * 0.06, 0.97 + rng() * 0.06, 0.97 + rng() * 0.06, 0.97 + rng() * 0.06],
    strikeFreq: jit(rng, 2600, 0.15),
    groanFrom: jit(rng, 96, 0.1),
    groanTo: 41
  };
}
var MAX_BOOM_VOICES = 6;
var TRACER_MIN_MS = 70;
var FAR_BOOM_MIN_MS = 400;
var DROPSHIP_MIN_MS = 6000;
var FLANK_MIN_MS = 4000;

class BattleSfx {
  ctx = null;
  bus = null;
  noiseBuf = null;
  cam = () => ({ x: 0.5, y: 0.5, radius: 0.6, ground: false });
  lastResumeTry = 0;
  lastPhase = null;
  zoomBand = 4;
  zoomGain = 1;
  zoomRadius = 0;
  busBaseGain = 0.9;
  lastTracerMs = 0;
  lastFarBoomMs = 0;
  lastDropshipMs = 0;
  lastFlankMs = 0;
  boomVoices = 0;
  boomShaper = null;
  boomTap = null;
  silenced = false;
  buffers = new Map;
  voiceStarts = new Map;
  streaks = new Map;
  streakSeq = 1;
  streakPoolFlip = 0;
  loops = new Map;
  loadStarted = false;
  variantFlip = 0;
  listenerGetter = null;
  eventSeed = 1;
  spatialLog = [];
  spaceVerb = null;
  setCamera(getter) {
    this.cam = getter;
  }
  setListenerPose(getter) {
    this.listenerGetter = getter;
  }
  spatialEvents() {
    return [...this.spatialLog];
  }
  debugListener() {
    const p = this.pose();
    return { x: p.x, y: p.y, radius: p.radius, ground: p.ground, heading: p.heading ?? null };
  }
  logSpatial(e) {
    this.spatialLog.push(e);
    if (this.spatialLog.length > 64)
      this.spatialLog.splice(0, this.spatialLog.length - 64);
  }
  nextSeed() {
    this.eventSeed = this.eventSeed * 1103515245 + 12345 & 2147483647;
    return this.eventSeed;
  }
  setZoomAudioLevel(z) {
    const band = clampZoomBand(z);
    if (band === this.zoomBand)
      return;
    this.zoomBand = band;
    this.zoomGain = zoomBusGain(band);
    this.zoomRadius = zoomVirtualRadius(band);
    this.applyZoomGain();
  }
  applyZoomGain() {
    if (!this.ctx || !this.bus)
      return;
    this.bus.gain.setTargetAtTime(this.busBaseGain * this.zoomGain, this.ctx.currentTime, 0.25);
  }
  attach() {
    const a = sound.getBattleBus();
    if (!a)
      return;
    const fresh = !this.ctx;
    this.ctx = a.ctx;
    this.bus = a.bus;
    const bt = sound.getBoomTap();
    if (bt)
      this.boomTap = bt.tap;
    if (fresh) {
      this.ensureNoise();
      this.ensureBoomShaper();
      this.ensureSpace();
      this.loadBuffers();
      this.busBaseGain = this.bus.gain.value;
    }
    this.applyZoomGain();
    this.wakeOutputs();
  }
  loadBuffers() {
    if (this.loadStarted || !this.ctx)
      return;
    this.loadStarted = true;
    const ctx = this.ctx;
    for (const file of [...Object.values(SFX_FILES), ...Object.values(VOICE_FILES)]) {
      fetch(`${SFX_BASE}${file}`).then((r) => {
        if (!r.ok)
          throw new Error(`sfx ${file}: HTTP ${r.status}`);
        return r.arrayBuffer();
      }).then((ab) => ctx.decodeAudioData(ab)).then((buf) => {
        this.buffers.set(file, buf);
      }).catch((e) => console.warn("[battle-sfx] produced file unavailable:", file, e));
    }
  }
  playFile(file, dest, gainValue, opts = {}) {
    const ctx = this.ctx;
    const buf = this.buffers.get(file);
    if (!ctx || !buf)
      return false;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    if (opts.rate)
      src.playbackRate.value = opts.rate;
    const g = ctx.createGain();
    g.gain.value = gainValue;
    let head = src;
    if (opts.lpFreq) {
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = opts.lpFreq;
      src.connect(lp);
      head = lp;
    }
    head.connect(g);
    g.connect(dest);
    if (opts.alsoTo)
      g.connect(opts.alsoTo);
    src.start();
    src.onended = () => {
      try {
        src.disconnect();
        g.disconnect();
        if (head !== src)
          head.disconnect();
      } catch {}
      opts.onEnded?.();
    };
    return true;
  }
  ensureBoomShaper() {
    if (!this.ctx || !this.bus || this.boomShaper)
      return;
    const ws = this.ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0;i < 256; i++) {
      const x = i / 128 - 1;
      curve[i] = Math.tanh(0.6 * x);
    }
    ws.curve = curve;
    ws.connect(this.bus);
    this.boomShaper = ws;
  }
  detach() {
    this.stopAllLoops();
    this.silenceOutputs();
  }
  reset() {
    this.lastPhase = null;
    this.spatialLog = [];
    this.stopAllLoops();
    this.wakeOutputs();
  }
  silenceOutputs() {
    if (!this.ctx)
      return;
    const t = this.ctx.currentTime;
    for (const node of [this.bus, this.boomTap]) {
      if (!node)
        continue;
      node.gain.cancelScheduledValues(t);
      node.gain.setTargetAtTime(0.0001, t, 0.05);
    }
    this.silenced = true;
  }
  wakeOutputs() {
    if (!this.silenced)
      return;
    this.silenced = false;
    this.applyZoomGain();
    if (this.ctx && this.boomTap) {
      this.boomTap.gain.setTargetAtTime(1, this.ctx.currentTime, 0.1);
    }
  }
  stopAllLoops() {
    for (const id of [...this.streaks.keys()])
      this.streakStop(id);
    for (const key of [...this.loops.keys()])
      this.setLoop(key, false, 0.5, 0.5, 0, 0);
  }
  get attached() {
    return this.ctx !== null;
  }
  ensureNoise() {
    if (!this.ctx || this.noiseBuf)
      return;
    const len = this.ctx.sampleRate * 4;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0;i < len; i++)
      d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
  }
  ensureSpace() {
    if (!this.ctx || !this.bus || this.spaceVerb)
      return;
    const c = this.ctx;
    const seconds = 1.6;
    const len = Math.floor(c.sampleRate * seconds);
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0;ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0;i < len; i++) {
        const n = Math.random() * 2 - 1;
        const prev = i > 0 ? d[i - 1] : 0;
        const smooth = 0.25 + 0.55 * (i / len);
        d[i] = (n * (1 - smooth) + prev * smooth) * Math.pow(1 - i / len, 2.1);
      }
    }
    const verb = c.createConvolver();
    verb.buffer = ir;
    const outGain = c.createGain();
    outGain.gain.value = 0.85;
    verb.connect(outGain);
    outGain.connect(this.bus);
    this.spaceVerb = verb;
  }
  spaceSend(wet) {
    if (!this.ctx || !this.spaceVerb || wet <= 0.01)
      return null;
    const g = this.ctx.createGain();
    g.gain.value = wet;
    g.connect(this.spaceVerb);
    return g;
  }
  live() {
    if (!this.ctx || !this.bus || sound.muted)
      return false;
    if (this.ctx.state !== "running") {
      const nowMs = performance.now();
      if (nowMs - this.lastResumeTry > 250) {
        this.lastResumeTry = nowMs;
        try {
          this.ctx.resume();
        } catch {}
      }
      return false;
    }
    return true;
  }
  noise(dur, offsetSec = 0) {
    if (!this.ctx || !this.noiseBuf)
      return null;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    s.loopStart = 0;
    s.loopEnd = Math.min(this.noiseBuf.duration, offsetSec + dur + 0.1);
    return s;
  }
  adsrGain(peak, attack, dur) {
    if (!this.ctx)
      return null;
    const t = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    return g;
  }
  play(node, stopAfter) {
    if (!this.ctx || !this.bus)
      return;
    node.connect(this.bus);
    const t = this.ctx.currentTime + stopAfter + 0.1;
    for (const n of [node]) {
      if (n instanceof AudioBufferSourceNode || n instanceof OscillatorNode) {
        try {
          n.start();
        } catch {}
        try {
          n.stop(t);
        } catch {}
        n.onended = () => {
          try {
            n.disconnect();
          } catch {}
        };
      }
    }
  }
  pose() {
    if (this.listenerGetter) {
      const l = this.listenerGetter();
      return {
        x: l.x,
        y: l.y,
        radius: Math.max(0.05, l.radius ?? 0.45),
        ground: l.ground ?? l.heading !== undefined,
        heading: l.heading
      };
    }
    const c = this.cam();
    const real = Math.max(0.05, c.radius);
    const r = this.zoomRadius > 0 ? this.zoomRadius : real;
    return { x: c.x, y: c.y, radius: r, ground: c.ground };
  }
  spatialAt(x, y) {
    const p = this.pose();
    let d = Math.hypot(x - p.x, y - p.y) / p.radius;
    if (p.ground)
      d *= 0.7;
    d = Math.min(1.2, Math.max(0, d));
    return {
      d,
      pan: eventPan(x, y, p, p.radius),
      dull: eventBehindDull(x, y, p),
      ground: p.ground
    };
  }
  eventChain(pan, dest) {
    const ctx = this.ctx;
    if (typeof ctx.createStereoPanner !== "function") {
      return { input: dest, done: () => {} };
    }
    const panner = ctx.createStereoPanner();
    panner.pan.value = clampPan(pan);
    panner.connect(dest);
    return {
      input: panner,
      done: () => {
        try {
          panner.disconnect();
        } catch {}
      }
    };
  }
  phase(p) {
    if (p === this.lastPhase)
      return;
    this.lastPhase = p;
    const stinger = stingerForPhase(p);
    if (!stinger || !this.live())
      return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    if (stinger === "touchdown") {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(70, t);
      o.frequency.exponentialRampToValueAtTime(26, t + 0.5);
      const g = this.adsrGain(0.2, 0.008, 0.55);
      o.connect(g);
      this.play(g, 0.9);
      o.start(t);
      o.stop(t + 1);
      const n = this.noise(0.9);
      if (n) {
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 420;
        const ng = this.adsrGain(0.24, 0.02, 0.9);
        n.connect(lp);
        lp.connect(ng);
        this.play(ng, 1.1);
        n.start(t);
        n.stop(t + 1.2);
      }
      const thud = this.noise(0.25);
      if (thud) {
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 350;
        bp.Q.value = 0.7;
        const tg = this.adsrGain(1.25, 0.005, 0.5);
        thud.connect(bp);
        bp.connect(tg);
        this.play(tg, 0.4);
        thud.start(t);
        thud.stop(t + 0.65);
      }
    } else if (stinger === "contact") {
      for (let i = 0;i < 3; i++) {
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = i % 2 === 0 ? 520 : 392;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 1200;
        const g = this.adsrGain(0.09, 0.05, 0.42);
        o.connect(lp);
        lp.connect(g);
        const at = t + i * 0.45;
        this.play(g, 1.6);
        o.start(at);
        o.stop(at + 0.6);
      }
    } else if (stinger === "weaponsFree") {
      const n = this.noise(1.6);
      if (n) {
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(9000, t);
        lp.frequency.exponentialRampToValueAtTime(400, t + 1.4);
        const g = this.adsrGain(0.5, 0.01, 1.6);
        n.connect(lp);
        lp.connect(g);
        this.play(g, 1.8);
        n.start(t);
        n.stop(t + 2);
      }
      const ig = this.noise(1.4);
      if (ig) {
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 700;
        bp.Q.value = 0.6;
        const gg = this.adsrGain(0.24, 0.01, 1.4);
        ig.connect(bp);
        bp.connect(gg);
        this.play(gg, 1.6);
        ig.start(t);
        ig.stop(t + 1.6);
      }
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(100, t);
      o.frequency.exponentialRampToValueAtTime(28, t + 1);
      const g = this.adsrGain(0.28, 0.01, 1.2);
      o.connect(g);
      this.play(g, 1.4);
      o.start(t);
      o.stop(t + 1.5);
      for (let i = 0;i < 4; i++) {
        window.setTimeout(() => this.tracer(i % 2 === 0 ? "crack" : "snipe"), 120 + i * 160);
      }
    }
  }
  explosion(x, y, big = false) {
    if (!this.live())
      return;
    if (this.boomVoices >= MAX_BOOM_VOICES)
      return;
    const now = performance.now();
    const sp = this.spatialAt(x, y);
    const d = sp.d;
    if (d > 0.8 && now - this.lastFarBoomMs < FAR_BOOM_MIN_MS)
      return;
    if (d > 0.8)
      this.lastFarBoomMs = now;
    const g = blastGain(d, sp.ground) * (big ? 1.35 : 1) * this.zoomGain;
    const cutoff = voiceCutoff(d);
    const out = this.boomTap ?? this.bus;
    const chain = this.eventChain(sp.pan, out);
    this.logSpatial({ kind: "explosion", x, y, dist01: d, gain: g, cutoff, pan: sp.pan, big });
    this.boomVoices++;
    const send = this.spaceSend(0.1 + 0.12 * d);
    const variant = this.variantFlip++;
    const release = () => {
      this.boomVoices = Math.max(0, this.boomVoices - 1);
      chain.done();
      if (send) {
        try {
          send.disconnect();
        } catch {}
      }
    };
    const played = this.playFile(explosionFile(big, d, variant), chain.input, g, {
      lpFreq: cutoff,
      alsoTo: send ?? undefined,
      onEnded: release
    });
    if (!played)
      this.boomFallback(chain.input, send, g, big, release);
  }
  boomFallback(dest, send, g, big, release) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const dur = big ? 1.7 : 1.05;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(big ? 95 : 110, t);
    o.frequency.exponentialRampToValueAtTime(34, t + dur * 0.8);
    const og = this.adsrGain(g * 0.9, 0.008, dur);
    o.connect(og);
    og.connect(dest);
    if (send)
      og.connect(send);
    o.start(t);
    o.stop(t + dur + 0.2);
    o.onended = () => {
      try {
        o.disconnect();
        og.disconnect();
      } catch {}
      release();
    };
  }
  shot(voice, x, y) {
    if (!this.live())
      return;
    const tune = VOICE_TUNING[voice];
    let st = this.voiceStarts.get(voice);
    if (!st) {
      st = { lastStartMs: 0, active: 0 };
      this.voiceStarts.set(voice, st);
    }
    if (st.active >= tune.cap)
      return;
    const now = performance.now();
    const startAt = Math.max(now, st.lastStartMs + tune.minGapMs) + shotJitterMs(this.nextSeed());
    st.lastStartMs = startAt;
    st.active++;
    const sp = this.spatialAt(x, y);
    const file = voiceFile(voice, sp.d);
    const gain = voice === "plasma" ? plasmaGain(sp.d, sp.ground) * tune.gain * this.zoomGain : blastGain(sp.d, sp.ground) * tune.gain * this.zoomGain;
    const cutoff = voice === "bank" ? 0 : voice === "plasma" ? Math.max(voiceCutoff(sp.d), 850) : voiceCutoff(sp.d);
    this.logSpatial({ kind: "voice", x, y, dist01: sp.d, gain, cutoff, pan: sp.pan, voice, file });
    const state = st;
    window.setTimeout(() => {
      state.active = Math.max(0, state.active - 1);
      if (!this.ctx || !this.bus || sound.muted)
        return;
      const out = this.boomTap ?? this.bus;
      const chain = this.eventChain(sp.pan, out);
      const played = this.playFile(file, chain.input, gain, {
        lpFreq: cutoff > 0 ? cutoff : undefined,
        onEnded: () => chain.done()
      });
      if (!played)
        chain.done();
    }, Math.max(0, startAt - now));
  }
  startLoopSource(file, dest, gainValue) {
    const ctx = this.ctx;
    const buf = this.buffers.get(file);
    if (!ctx || !buf)
      return null;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = gainValue;
    src.connect(gain);
    gain.connect(dest);
    src.start();
    return { src, gain };
  }
  streakStart(x, y, far = false) {
    if (!this.live())
      return -1;
    const sp = this.spatialAt(x, y);
    let file;
    if (far)
      file = VOICE_FILES.streakFar;
    else if (this.streaks.size > 0) {
      const pool = [VOICE_FILES.streakPoolB, VOICE_FILES.streakPoolC, VOICE_FILES.streakPoolD];
      file = pool[this.streakPoolFlip++ % pool.length];
    } else
      file = VOICE_FILES.streakClose;
    const out = this.boomTap ?? this.bus;
    const chain = this.eventChain(sp.pan, out);
    const g = Math.max(blastGain(sp.d, sp.ground), 0.1) * 0.42 * this.zoomGain;
    const started = this.startLoopSource(file, chain.input, g);
    if (!started) {
      chain.done();
      return -1;
    }
    const id = this.streakSeq++;
    this.streaks.set(id, { ...started, done: chain.done });
    this.logSpatial({ kind: "streak", x, y, dist01: sp.d, gain: g, cutoff: blastCutoff(sp.d), pan: sp.pan, voice: "streak", file });
    return id;
  }
  streakStop(id) {
    const s = this.streaks.get(id);
    if (!s)
      return;
    this.streaks.delete(id);
    if (!this.ctx)
      return;
    const t = this.ctx.currentTime;
    try {
      s.gain.gain.cancelScheduledValues(t);
      s.gain.gain.setTargetAtTime(0.0001, t, 0.05);
      s.src.stop(t + 0.25);
    } catch {}
    window.setTimeout(() => {
      try {
        s.src.disconnect();
        s.gain.disconnect();
      } catch {}
      s.done();
    }, 300);
  }
  setLoop(key, on, x, y, gainScale, floor) {
    const cur = this.loops.get(key);
    if (on) {
      if (!this.live())
        return;
      const sp = this.spatialAt(x, y);
      const g = Math.max(blastGain(sp.d, sp.ground), floor) * gainScale * this.zoomGain;
      if (cur) {
        cur.gain.gain.setTargetAtTime(g, this.ctx.currentTime, 0.25);
        return;
      }
      const file = key === "emp" ? VOICE_FILES.empLoop : key === "gravitron" ? VOICE_FILES.gravitronLoop : VOICE_FILES.bootsLoop;
      const out = this.boomTap ?? this.bus;
      const chain = this.eventChain(sp.pan, out);
      const started = this.startLoopSource(file, chain.input, 0.0001);
      if (!started) {
        chain.done();
        return;
      }
      started.gain.gain.setTargetAtTime(g, this.ctx.currentTime, 0.3);
      this.loops.set(key, { ...started, done: chain.done });
      this.logSpatial({ kind: "loop", x, y, dist01: sp.d, gain: g, cutoff: blastCutoff(sp.d), pan: sp.pan, voice: key, file });
    } else if (cur) {
      this.loops.delete(key);
      if (!this.ctx)
        return;
      const t = this.ctx.currentTime;
      try {
        cur.gain.gain.cancelScheduledValues(t);
        cur.gain.gain.setTargetAtTime(0.0001, t, 0.06);
        cur.src.stop(t + 0.3);
      } catch {}
      window.setTimeout(() => {
        try {
          cur.src.disconnect();
          cur.gain.disconnect();
        } catch {}
        cur.done();
      }, 350);
    }
  }
  setEmitter(kind, on, x = 0.5, y = 0.5) {
    if (kind === "emp")
      this.setLoop("emp", on, x, y, 0.34, 0.3);
    else
      this.setLoop("gravitron", on, x, y, 0.55, 0.12);
  }
  setBoots(on, x = 0.5, y = 0.5) {
    this.setLoop("boots", on, x, y, 0.5, 0.2);
  }
  tracer(kind = "crack", x, y) {
    if (!this.live())
      return;
    const now = performance.now();
    if (now - this.lastTracerMs < TRACER_MIN_MS)
      return;
    this.lastTracerMs = now;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const sp = x !== undefined && y !== undefined ? this.spatialAt(x, y) : null;
    const dg = sp ? blastGain(sp.d, sp.ground) : 0.55;
    if (dg < 0.04)
      return;
    const dull = sp ? fireDull(sp.d) * sp.dull : 1;
    const pitch = jit(mulberry322(this.nextSeed()), 1, 0.05);
    const chain = sp ? this.eventChain(sp.pan, this.bus) : null;
    const bus = chain ? chain.input : this.bus;
    if (sp && x !== undefined && y !== undefined) {
      this.logSpatial({ kind: "tracer", x, y, dist01: sp.d, gain: dg, cutoff: blastCutoff(sp.d), pan: sp.pan, tracerKind: kind });
    }
    if (chain)
      window.setTimeout(() => chain.done(), kind === "snipe" ? 340 : 300);
    if (kind === "crack") {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(1450 * pitch, t);
      o.frequency.exponentialRampToValueAtTime(310 * pitch, t + 0.11);
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 4200 * dull;
      const g = this.adsrGain(0.13 * dg, 0.004, 0.14);
      o.connect(lp);
      lp.connect(g);
      g.connect(bus);
      o.start(t);
      o.stop(t + 0.22);
      o.onended = () => {
        try {
          o.disconnect();
          lp.disconnect();
          g.disconnect();
        } catch {}
      };
      const n = this.noise(0.05);
      if (n) {
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 3200 * (0.55 + 0.45 * dull);
        const ng = this.adsrGain(0.05 * dg, 0.002, 0.05);
        n.connect(hp);
        hp.connect(ng);
        ng.connect(bus);
        n.start(t);
        n.stop(t + 0.1);
        n.onended = () => {
          try {
            n.disconnect();
            hp.disconnect();
            ng.disconnect();
          } catch {}
        };
      }
    } else if (kind === "snipe") {
      const n = this.noise(0.16);
      if (n) {
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 1900 * (0.5 + 0.5 * dull);
        const g = this.adsrGain(0.085 * dg, 0.002, 0.16);
        n.connect(hp);
        hp.connect(g);
        g.connect(bus);
        n.start(t);
        n.stop(t + 0.26);
        n.onended = () => {
          try {
            n.disconnect();
            hp.disconnect();
            g.disconnect();
          } catch {}
        };
      }
      const cb = this.noise(0.09);
      if (cb) {
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 1350;
        bp.Q.value = 1.1;
        const cg = this.adsrGain(0.2 * dg, 0.002, 0.09);
        cb.connect(bp);
        bp.connect(cg);
        cg.connect(bus);
        cb.start(t);
        cb.stop(t + 0.16);
        cb.onended = () => {
          try {
            cb.disconnect();
            bp.disconnect();
            cg.disconnect();
          } catch {}
        };
      }
      const o = ctx.createOscillator();
      o.type = "square";
      o.frequency.setValueAtTime(2300 * pitch, t);
      o.frequency.exponentialRampToValueAtTime(420 * pitch, t + 0.1);
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 5000 * dull;
      const og = this.adsrGain(0.075 * dg, 0.002, 0.12);
      o.connect(lp);
      lp.connect(og);
      og.connect(bus);
      o.start(t);
      o.stop(t + 0.2);
      o.onended = () => {
        try {
          o.disconnect();
          lp.disconnect();
          og.disconnect();
        } catch {}
      };
      const th = ctx.createOscillator();
      th.type = "sine";
      th.frequency.setValueAtTime(140 * pitch, t);
      th.frequency.exponentialRampToValueAtTime(55 * pitch, t + 0.12);
      const thg = this.adsrGain(0.055 * dg, 0.004, 0.16);
      th.connect(thg);
      thg.connect(bus);
      th.start(t);
      th.stop(t + 0.24);
      th.onended = () => {
        try {
          th.disconnect();
          thg.disconnect();
        } catch {}
      };
    } else {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(290 * pitch, t);
      o.frequency.exponentialRampToValueAtTime(85 * pitch, t + 0.1);
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 900 * (0.55 + 0.45 * dull);
      const g = this.adsrGain(0.1 * dg, 0.005, 0.14);
      o.connect(lp);
      lp.connect(g);
      g.connect(bus);
      o.start(t);
      o.stop(t + 0.22);
      o.onended = () => {
        try {
          o.disconnect();
          lp.disconnect();
          g.disconnect();
        } catch {}
      };
      const n = this.noise(0.1);
      if (n) {
        const nbp = ctx.createBiquadFilter();
        nbp.type = "bandpass";
        nbp.frequency.value = 500 * (0.65 + 0.35 * dull);
        nbp.Q.value = 0.8;
        const ng = this.adsrGain(0.07 * dg, 0.004, 0.1);
        n.connect(nbp);
        nbp.connect(ng);
        ng.connect(bus);
        n.start(t);
        n.stop(t + 0.18);
        n.onended = () => {
          try {
            n.disconnect();
            nbp.disconnect();
            ng.disconnect();
          } catch {}
        };
      }
    }
  }
  impact(x, y, metal = true) {
    if (!this.live())
      return;
    const sp = this.spatialAt(x, y);
    const prm = impactParams(sp.d, sp.ground, this.nextSeed());
    const g = prm.gain;
    if (g < 0.05)
      return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const out = this.boomShaper ?? this.bus;
    const chain = this.eventChain(sp.pan, out);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = Math.max(300, prm.cutoff * sp.dull);
    lp.connect(chain.input);
    const dest = lp;
    this.logSpatial({ kind: "impact", x, y, dist01: sp.d, gain: g, cutoff: lp.frequency.value, pan: sp.pan });
    window.setTimeout(() => chain.done(), 1400);
    if (metal) {
      const partials = [
        [211, 0.5],
        [347, 0.34],
        [522, 0.24],
        [833, 0.14]
      ];
      partials.forEach(([f, a], i) => {
        const o = ctx.createOscillator();
        o.type = "triangle";
        o.frequency.value = f * prm.detune[i];
        const og = this.adsrGain(g * 0.95 * a, 0.003, 0.65);
        o.connect(og);
        og.connect(dest);
        o.start(t);
        o.stop(t + 0.8);
        o.onended = () => {
          try {
            o.disconnect();
            og.disconnect();
          } catch {}
        };
      });
      const pb = this.noise(0.28);
      if (pb) {
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 480;
        bp.Q.value = 0.7;
        const pg = this.adsrGain(g * 0.9, 0.003, 0.5);
        pb.connect(bp);
        bp.connect(pg);
        pg.connect(dest);
        pb.start(t);
        pb.stop(t + 0.4);
        pb.onended = () => {
          try {
            pb.disconnect();
            bp.disconnect();
            pg.disconnect();
          } catch {}
        };
      }
      const pb2 = this.noise(0.22);
      if (pb2) {
        const bp2 = ctx.createBiquadFilter();
        bp2.type = "bandpass";
        bp2.frequency.value = 720;
        bp2.Q.value = 0.9;
        const pg2 = this.adsrGain(g * 0.55, 0.003, 0.4);
        pb2.connect(bp2);
        bp2.connect(pg2);
        pg2.connect(dest);
        pb2.start(t);
        pb2.stop(t + 0.32);
        pb2.onended = () => {
          try {
            pb2.disconnect();
            bp2.disconnect();
            pg2.disconnect();
          } catch {}
        };
      }
      const n = this.noise(0.07);
      if (n) {
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = prm.strikeFreq;
        bp.Q.value = 1.4;
        const ng = this.adsrGain(g * 0.38, 0.002, 0.07);
        n.connect(bp);
        bp.connect(ng);
        ng.connect(dest);
        n.start(t);
        n.stop(t + 0.14);
        n.onended = () => {
          try {
            n.disconnect();
            bp.disconnect();
            ng.disconnect();
          } catch {}
        };
      }
    } else {
      const dn = this.noise(0.3);
      if (dn) {
        const lp2 = ctx.createBiquadFilter();
        lp2.type = "lowpass";
        lp2.frequency.value = 700;
        const dg2 = this.adsrGain(g * 0.85, 0.004, 0.45);
        dn.connect(lp2);
        lp2.connect(dg2);
        dg2.connect(dest);
        dn.start(t);
        dn.stop(t + 0.45);
        dn.onended = () => {
          try {
            dn.disconnect();
            lp2.disconnect();
            dg2.disconnect();
          } catch {}
        };
      }
      const dn2 = this.noise(0.25);
      if (dn2) {
        const bp3 = ctx.createBiquadFilter();
        bp3.type = "bandpass";
        bp3.frequency.value = 430;
        bp3.Q.value = 0.8;
        const dg3 = this.adsrGain(g * 0.75, 0.004, 0.4);
        dn2.connect(bp3);
        bp3.connect(dg3);
        dg3.connect(dest);
        dn2.start(t);
        dn2.stop(t + 0.5);
        dn2.onended = () => {
          try {
            dn2.disconnect();
            bp3.disconnect();
            dg3.disconnect();
          } catch {}
        };
      }
      const ko = ctx.createOscillator();
      ko.type = "sine";
      ko.frequency.setValueAtTime(340, t);
      ko.frequency.exponentialRampToValueAtTime(180, t + 0.3);
      const kg = this.adsrGain(g * 0.55, 0.004, 0.4);
      ko.connect(kg);
      kg.connect(dest);
      ko.start(t);
      ko.stop(t + 0.5);
      ko.onended = () => {
        try {
          ko.disconnect();
          kg.disconnect();
        } catch {}
      };
    }
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(prm.groanFrom, t);
    o.frequency.exponentialRampToValueAtTime(prm.groanTo, t + 0.7);
    const og = this.adsrGain(g * 0.2, 0.012, 0.55);
    o.connect(og);
    og.connect(dest);
    o.start(t);
    o.stop(t + 1.05);
    o.onended = () => {
      try {
        o.disconnect();
        og.disconnect();
        lp.disconnect();
      } catch {}
    };
  }
  dropship() {
    if (!this.live())
      return;
    const now = performance.now();
    if (now - this.lastDropshipMs < DROPSHIP_MIN_MS)
      return;
    this.lastDropshipMs = now;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(60, t);
    o.frequency.linearRampToValueAtTime(115, t + 2);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 500;
    const g = this.adsrGain(0.1, 0.6, 2.2);
    o.connect(lp);
    lp.connect(g);
    g.connect(this.bus);
    o.start(t);
    o.stop(t + 2.4);
    o.onended = () => {
      try {
        o.disconnect();
        lp.disconnect();
        g.disconnect();
      } catch {}
    };
  }
  flankCrash() {
    if (!this.live())
      return;
    const now = performance.now();
    if (now - this.lastFlankMs < FLANK_MIN_MS)
      return;
    this.lastFlankMs = now;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const n = this.noise(1.2);
    if (!n)
      return;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 850;
    bp.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    n.connect(bp);
    bp.connect(g);
    g.connect(this.bus);
    n.start(t);
    n.stop(t + 1.4);
    n.onended = () => {
      try {
        n.disconnect();
        bp.disconnect();
        g.disconnect();
      } catch {}
    };
  }
  orderAccepted() {
    if (!this.live())
      return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    for (const [f, dt] of [[660, 0], [990, 0.07]]) {
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.value = f;
      const g = this.adsrGain(0.07, 0.005, 0.09);
      o.connect(g);
      g.connect(this.bus);
      o.start(t + dt);
      o.stop(t + dt + 0.15);
      o.onended = () => {
        try {
          o.disconnect();
          g.disconnect();
        } catch {}
      };
    }
  }
  orderRejected() {
    if (!this.live())
      return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    for (const [f, dt] of [[130, 0], [98, 0.13]]) {
      const o = ctx.createOscillator();
      o.type = "square";
      o.frequency.value = f;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 600;
      const g = this.adsrGain(0.14, 0.005, 0.12);
      o.connect(lp);
      lp.connect(g);
      g.connect(this.bus);
      o.start(t + dt);
      o.stop(t + dt + 0.2);
      o.onended = () => {
        try {
          o.disconnect();
          lp.disconnect();
          g.disconnect();
        } catch {}
      };
    }
  }
  ping() {
    if (!this.live())
      return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    for (const [f, dt] of [[1180, 0], [880, 0.12]]) {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = f;
      const g = this.adsrGain(0.09, 0.005, 0.1);
      o.connect(g);
      g.connect(this.bus);
      o.start(t + dt);
      o.stop(t + dt + 0.18);
      o.onended = () => {
        try {
          o.disconnect();
          g.disconnect();
        } catch {}
      };
    }
  }
  blip() {
    if (!this.live())
      return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = 740;
    const g = this.adsrGain(0.05, 0.005, 0.07);
    o.connect(g);
    g.connect(this.bus);
    o.start(t);
    o.stop(t + 0.12);
    o.onended = () => {
      try {
        o.disconnect();
        g.disconnect();
      } catch {}
    };
  }
  uiClick() {
    sound.click();
  }
  victor(attackerWon) {
    if (!this.live())
      return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    if (attackerWon) {
      for (const f of [196, 197.5]) {
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = f;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 900;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.12, t + 0.8);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
        o.connect(lp);
        lp.connect(g);
        g.connect(this.bus);
        o.start(t);
        o.stop(t + 2.8);
        o.onended = () => {
          try {
            o.disconnect();
            lp.disconnect();
            g.disconnect();
          } catch {}
        };
      }
      for (const dt of [0, 0.5, 1]) {
        const o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(58, t + dt);
        o.frequency.exponentialRampToValueAtTime(32, t + dt + 0.3);
        const g = this.adsrGain(0.16, 0.01, 0.4);
        o.connect(g);
        g.connect(this.bus);
        o.start(t + dt);
        o.stop(t + dt + 0.6);
        o.onended = () => {
          try {
            o.disconnect();
            g.disconnect();
          } catch {}
        };
      }
    } else {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(196, t);
      o.frequency.exponentialRampToValueAtTime(98, t + 2.2);
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 700;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.11, t + 0.5);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
      o.connect(lp);
      lp.connect(g);
      g.connect(this.bus);
      o.start(t);
      o.stop(t + 2.8);
      o.onended = () => {
        try {
          o.disconnect();
          lp.disconnect();
          g.disconnect();
        } catch {}
      };
    }
  }
}
var battleSfx = new BattleSfx;

// src/game/audio/engine-voice.ts
var ENGINE_AUDIO_BASE = "/audio/engines/";
var ELECTRIC_PAIR = {
  id: "electric",
  machine: "buggy",
  take: "electric-B (Mitsubishi i-MiEV interior whir, CC BY 3.0 jakobthiesen)",
  idleFile: "engine-electric-idle.m4a",
  fullFile: "engine-electric-full.m4a",
  idleDurationS: 6,
  fullDurationS: 6,
  gain: 2.2
};
var FUEL_PAIRS = {
  draconians: {
    id: "draconians-fuel",
    machine: "buggy",
    take: "run-A (VW dune buggy drive-around, CC0 craigsmith 675200)",
    idleFile: "engine-draconians-idle.m4a",
    fullFile: "engine-draconians-full.m4a",
    idleDurationS: 3.6,
    fullDurationS: 6,
    gain: 0.85
  },
  nephilim: {
    id: "nephilim-fuel",
    machine: "buggy",
    take: "hold-D (supercharged V8 hot rod, CC BY 3.0 Ears68)",
    idleFile: "engine-nephilim-idle.m4a",
    fullFile: "engine-nephilim-full.m4a",
    idleDurationS: 6,
    fullDurationS: 6,
    gain: 0.3
  },
  grays: {
    id: "grays-fuel",
    machine: "buggy",
    take: "hold-E (two-stroke, CC0 Mihacappy)",
    idleFile: "engine-grays-idle.m4a",
    fullFile: "engine-grays-full.m4a",
    idleDurationS: 6,
    fullDurationS: 6,
    gain: 0.75
  },
  ashtar: {
    id: "ashtar-fuel",
    machine: "buggy",
    take: "hold-F (1974 VW Bug, hood contact mic, CC0 be_a_hero_not_a_patriot)",
    idleFile: "engine-ashtar-idle.m4a",
    fullFile: "engine-ashtar-full.m4a",
    idleDurationS: 6,
    fullDurationS: 6,
    gain: 1.1
  },
  annunaki: {
    id: "annunaki-fuel",
    machine: "buggy",
    take: "boxerbuggy-A (Huacachina dune-buggy pass, CC0 kyles 413905; identity flag in its INDEX)",
    idleFile: "engine-annunaki-idle.m4a",
    fullFile: "engine-annunaki-full.m4a",
    idleDurationS: 6,
    fullDurationS: 6,
    gain: 0.85
  },
  watchers: {
    id: "watchers-fuel",
    machine: "buggy",
    take: "rotary-B-CLEAN (Mazda RX-8 Renesis sweep, CC BY 3.0 cz125cz125; cleaned to the owner's order, heart-approved Nov 9 2026)",
    idleFile: "engine-watchers-idle.m4a",
    fullFile: "engine-watchers-full.m4a",
    idleDurationS: 5,
    fullDurationS: 5.5,
    gain: 0.95
  }
};
var ALL_ENGINE_PAIRS = [
  ELECTRIC_PAIR,
  ...Object.values(FUEL_PAIRS)
];
var ALL_ENGINE_FILES = ALL_ENGINE_PAIRS.flatMap((p) => [p.idleFile, p.fullFile]);
function enginePairFor(race, source, machine = "buggy") {
  if (machine === "ship")
    return ELECTRIC_PAIR;
  if (source === "battery")
    return ELECTRIC_PAIR;
  if (!race)
    return null;
  return FUEL_PAIRS[race] ?? null;
}
function engineFileFor(pair, state) {
  return state === "full" ? pair.fullFile : pair.idleFile;
}
var clamp01 = (v) => Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
var MOTOR_VOLUME = 0.5;
function engineVoiceCommand(input) {
  const silent = { pair: null, state: "idle", file: null, gain: 0 };
  if (!input.running)
    return silent;
  const ear = clamp01(input.earshot01);
  if (ear <= 0)
    return silent;
  const pair = enginePairFor(input.race, input.source, input.machine ?? "buggy");
  if (!pair)
    return silent;
  const state = input.moving ? "full" : "idle";
  return { pair, state, file: engineFileFor(pair, state), gain: pair.gain * ear * MOTOR_VOLUME };
}
var ENGINE_SWITCH_FADE_TC = 0.05;

class EngineVoicePlayer {
  buffers = new Map;
  loadStarted = false;
  live = null;
  wantedKey = null;
  lastInput = null;
  loadBuffers(ctx) {
    if (this.loadStarted)
      return;
    this.loadStarted = true;
    for (const pair of ALL_ENGINE_PAIRS) {
      for (const state of ["idle", "full"]) {
        const file = engineFileFor(pair, state);
        const key = `${pair.id}:${state}`;
        fetch(`${ENGINE_AUDIO_BASE}${file}`).then((r) => {
          if (!r.ok)
            throw new Error(`engine ${file}: HTTP ${r.status}`);
          return r.arrayBuffer();
        }).then((ab) => ctx.decodeAudioData(ab)).then((buf) => {
          this.buffers.set(file, buf);
          if (this.wantedKey === key)
            this.kick();
        }).catch((e) => console.warn("[engine-voice] loop unavailable:", file, e));
      }
    }
  }
  kick() {
    if (this.lastInput)
      this.update(this.lastInput);
  }
  fadeOut(live, ctx, tc = 0.07, stopAfter = 0.3) {
    const t = ctx.currentTime;
    try {
      live.gain.gain.cancelScheduledValues(t);
      live.gain.gain.setTargetAtTime(0.0001, t, tc);
      live.src.stop(t + stopAfter);
    } catch {}
    window.setTimeout(() => {
      try {
        live.src.disconnect();
        live.gain.disconnect();
      } catch {}
    }, 350);
  }
  update(input) {
    this.lastInput = input;
    const cmd = engineVoiceCommand(input);
    this.wantedKey = cmd.pair ? `${cmd.pair.id}:${cmd.state}` : null;
    if (sound.muted) {
      this.stopAll();
      return;
    }
    const got = sound.getBattleBus();
    if (!got) {
      this.stopAll();
      return;
    }
    const { ctx, bus } = got;
    this.loadBuffers(ctx);
    const t = ctx.currentTime;
    if (!cmd.pair || !cmd.file) {
      if (this.live) {
        const old = this.live;
        this.live = null;
        this.fadeOut(old, ctx);
      }
      return;
    }
    const key = `${cmd.pair.id}:${cmd.state}`;
    if (this.live && this.live.key === key) {
      this.live.gain.gain.setTargetAtTime(Math.max(0.0001, cmd.gain), t, 0.1);
      return;
    }
    if (this.live) {
      const old = this.live;
      this.live = null;
      this.fadeOut(old, ctx, ENGINE_SWITCH_FADE_TC, 0.35);
    }
    const buf = this.buffers.get(cmd.file);
    if (!buf)
      return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.playbackRate.value = 1;
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    gain.gain.setTargetAtTime(Math.max(0.0001, cmd.gain), t, ENGINE_SWITCH_FADE_TC);
    src.connect(gain);
    gain.connect(bus);
    src.start(0);
    this.live = { key, src, gain };
  }
  stopAll() {
    this.wantedKey = null;
    if (!this.live)
      return;
    const old = this.live;
    this.live = null;
    const got = sound.getBattleBus();
    if (got)
      this.fadeOut(old, got.ctx, 0.05, 0.25);
    else {
      try {
        old.src.stop();
      } catch {}
    }
  }
  debugLive() {
    if (!this.live)
      return null;
    return { key: this.live.key, rate: this.live.src.playbackRate.value };
  }
}
var engineVoice = new EngineVoicePlayer;

// bench/spryte/soundcheck.ts
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(cond, timeoutMs, stepMs = 100) {
  const t0 = performance.now();
  while (performance.now() - t0 < timeoutMs) {
    if (cond())
      return true;
    await sleep(stepMs);
  }
  return cond();
}
var approx = (a, b, tol = 0.0001) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
var DISK_ENGINE_FILES = [
  "engine-annunaki-full.m4a",
  "engine-annunaki-idle.m4a",
  "engine-annunaki-ship-full.m4a",
  "engine-annunaki-ship-idle.m4a",
  "engine-annunaki.mp3",
  "engine-ashtar-full.m4a",
  "engine-ashtar-idle.m4a",
  "engine-ashtar-ship-full.m4a",
  "engine-ashtar-ship-idle.m4a",
  "engine-ashtar.mp3",
  "engine-draconians-full.m4a",
  "engine-draconians-idle.m4a",
  "engine-draconians-ship-full.m4a",
  "engine-draconians-ship-idle.m4a",
  "engine-draconians.mp3",
  "engine-electric-full.m4a",
  "engine-electric-idle.m4a",
  "engine-electric.mp3",
  "engine-grays-full.m4a",
  "engine-grays-idle.m4a",
  "engine-grays-ship-full.m4a",
  "engine-grays-ship-idle.m4a",
  "engine-grays.mp3",
  "engine-nephilim-full.m4a",
  "engine-nephilim-idle.m4a",
  "engine-nephilim-ship-full.m4a",
  "engine-nephilim-ship-idle.m4a",
  "engine-nephilim.mp3",
  "engine-ship-electric-full.m4a",
  "engine-ship-electric-idle.m4a",
  "engine-watchers-full.m4a",
  "engine-watchers-idle.m4a",
  "engine-watchers-ship-full.m4a",
  "engine-watchers-ship-idle.m4a",
  "engine-watchers.mp3"
];
async function runSoundcheck() {
  const failures = [];
  const files = [];
  const events = [];
  const ev = (event, ok, detail) => {
    events.push({ event, ok, detail });
    if (!ok)
      failures.push(`${event}: ${detail}`);
  };
  const plays = [];
  const loopsStarted = [];
  let oscStarts = 0, bufStarts = 0;
  const oscStart = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function(...a) {
    oscStarts++;
    return oscStart.apply(this, a);
  };
  const bufStart = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function(...a) {
    bufStarts++;
    return bufStart.apply(this, a);
  };
  const sfx = battleSfx;
  const origPlay = sfx.playFile.bind(battleSfx);
  sfx.playFile = (f, d, g, o) => {
    plays.push({ file: f, gain: g, rate: o?.rate ?? null, lpFreq: o?.lpFreq ?? null });
    return origPlay(f, d, g, o);
  };
  const origLoop = sfx.startLoopSource.bind(battleSfx);
  sfx.startLoopSource = (f, d, g) => {
    loopsStarted.push({ file: f, gain: g });
    return origLoop(f, d, g);
  };
  battleSfx.attach();
  const expectedBuffers = Object.keys(SFX_FILES).length + Object.keys(VOICE_FILES).length;
  const loaded = await waitFor(() => {
    if (sfx.ctx && sfx.ctx.state !== "running")
      sfx.ctx.resume().catch(() => {});
    return sfx.buffers.size >= expectedBuffers;
  }, 25000);
  ev("attach + file decode preload", loaded, loaded ? `${sfx.buffers.size}/${expectedBuffers} produced files decoded by the game's own loader` : `only ${sfx.buffers.size}/${expectedBuffers} buffers loaded after 25s`);
  const ctx = sfx.ctx;
  if (!ctx) {
    failures.push("no AudioContext — sound engine never attached");
    return { pass: false, failures, files, events, motors: { pairsChecked: 0, commandsChecked: 0, ok: false, detail: "skipped — no ctx" }, gaps: [] };
  }
  const decodeCheck = async (url) => {
    try {
      const r = await fetch(url);
      if (!r.ok)
        return null;
      const buf = await ctx.decodeAudioData(await r.arrayBuffer());
      return buf.duration > 0 ? buf.duration : null;
    } catch {
      return null;
    }
  };
  for (const f of Object.values(SFX_FILES)) {
    const d = await decodeCheck(`${SFX_BASE}${f}`);
    files.push({ file: f, where: "battle-sfx SFX_FILES", ok: d !== null, durationS: d });
    if (d === null)
      failures.push(`file ${f}: fetch/decode failed`);
  }
  for (const f of Object.values(VOICE_FILES)) {
    const d = await decodeCheck(`${SFX_BASE}${f}`);
    files.push({ file: f, where: "battle-sfx VOICE_FILES", ok: d !== null, durationS: d });
    if (d === null)
      failures.push(`file ${f}: fetch/decode failed`);
  }
  for (const f of DISK_ENGINE_FILES) {
    const d = await decodeCheck(`${ENGINE_AUDIO_BASE}${f}`);
    const reachable = ALL_ENGINE_FILES.includes(f);
    files.push({ file: f, where: reachable ? "engines (reachable: ALL_ENGINE_FILES)" : "engines (on disk, not reachable)", ok: d !== null, durationS: d });
    if (d === null)
      failures.push(`engine file ${f}: fetch/decode failed`);
  }
  battleSfx.setCamera(() => ({ x: 0.5, y: 0.5, radius: 0.6, ground: false }));
  const NEAR = { x: 0.56, y: 0.5 }, FAR = { x: 1.04, y: 0.5 }, MAXD = { x: 1.22, y: 0.5 };
  const dOf = (p) => Math.min(1.2, Math.hypot(p.x - 0.5, p.y - 0.5) / 0.6);
  const boomCalls = [
    { big: false, at: NEAR },
    { big: true, at: NEAR },
    { big: true, at: NEAR },
    { big: false, at: FAR },
    { big: true, at: FAR }
  ];
  const playsBeforeBooms = plays.length;
  for (const b of boomCalls) {
    battleSfx.explosion(b.at.x, b.at.y, b.big);
    await sleep(550);
  }
  await waitFor(() => plays.length >= playsBeforeBooms + boomCalls.length, 4000);
  {
    const recs = plays.slice(playsBeforeBooms, playsBeforeBooms + boomCalls.length);
    let ok = recs.length === boomCalls.length;
    const detail = [];
    boomCalls.forEach((b, i) => {
      const d = dOf(b.at);
      const wantFile = explosionFile(b.big, d, i);
      const wantGain = blastGain(d, false) * (b.big ? 1.35 : 1);
      const rec = recs[i];
      if (!rec) {
        ok = false;
        detail.push(`#${i} no play recorded`);
        return;
      }
      if (rec.file !== wantFile) {
        ok = false;
        detail.push(`#${i} file ${rec.file} ≠ ${wantFile}`);
      }
      if (!approx(rec.gain, wantGain)) {
        ok = false;
        detail.push(`#${i} gain ${rec.gain.toFixed(4)} ≠ ${wantGain.toFixed(4)}`);
      }
    });
    ev("explosion() → baked boom files at blastGain", ok, ok ? `5 explosions: near/far takes, big-near alternates ${SFX_FILES.bigNear}/${SFX_FILES.bigNearB}, gains match blastGain×(1.35 big)` : detail.join("; "));
  }
  const voices = ["turret", "bulwark", "reaver", "longeye", "plasma", "trebuchet", "bank"];
  for (const v of voices) {
    const gap = VOICE_TUNING[v].minGapMs + 250;
    const before = plays.length;
    battleSfx.shot(v, NEAR.x, NEAR.y);
    await waitFor(() => plays.length > before, 3000);
    await sleep(gap);
    const beforeFar = plays.length;
    battleSfx.shot(v, FAR.x, FAR.y);
    await waitFor(() => plays.length > beforeFar, 3000);
    await sleep(150);
    const near = plays[before], far = plays[beforeFar];
    const tune = VOICE_TUNING[v];
    const wantNearGain = v === "plasma" ? plasmaGain(dOf(NEAR), false) * tune.gain : blastGain(dOf(NEAR), false) * tune.gain;
    const wantFarGain = v === "plasma" ? plasmaGain(dOf(FAR), false) * tune.gain : blastGain(dOf(FAR), false) * tune.gain;
    let ok = !!near && !!far;
    const detail = [];
    if (near && near.file !== voiceFile(v, dOf(NEAR))) {
      ok = false;
      detail.push(`near file ${near.file}`);
    }
    if (far && far.file !== voiceFile(v, dOf(FAR))) {
      ok = false;
      detail.push(`far file ${far.file}`);
    }
    if (near && !approx(near.gain, wantNearGain)) {
      ok = false;
      detail.push(`near gain ${near.gain.toFixed(4)} ≠ ${wantNearGain.toFixed(4)}`);
    }
    if (far && !approx(far.gain, wantFarGain)) {
      ok = false;
      detail.push(`far gain ${far.gain.toFixed(4)} ≠ ${wantFarGain.toFixed(4)}`);
    }
    if (near && far && !(near.gain > far.gain)) {
      ok = false;
      detail.push("near not louder than far");
    }
    ev(`shot('${v}') near+far`, ok, ok ? `${near?.file} → ${far?.file}, gains ${near?.gain.toFixed(3)} > ${far?.gain.toFixed(3)}` : detail.join("; ") || "missing play records");
    await sleep(gap);
  }
  {
    const before = plays.length;
    battleSfx.shot("plasma", MAXD.x, MAXD.y);
    await waitFor(() => plays.length > before, 3000);
    const rec = plays[before];
    const floor = PLASMA_FLOOR * VOICE_TUNING.plasma.gain;
    const ok = !!rec && rec.gain >= floor * 0.999 && approx(rec.gain, plasmaGain(1.2, false) * VOICE_TUNING.plasma.gain);
    ev("plasma presence floor at d=1.2", ok, rec ? `gain ${rec.gain.toFixed(4)} vs floor ${floor.toFixed(4)} (PLASMA_FLOOR ${PLASMA_FLOOR} × tuning)` : "no play recorded");
  }
  {
    const before = loopsStarted.length;
    const id1 = battleSfx.streakStart(NEAR.x, NEAR.y);
    const id2 = battleSfx.streakStart(FAR.x, FAR.y);
    const id3 = battleSfx.streakStart(FAR.x, FAR.y, true);
    const recs = loopsStarted.slice(before);
    const want = [VOICE_FILES.streakClose, VOICE_FILES.streakPoolB, VOICE_FILES.streakFar];
    const ok = id1 > 0 && id2 > 0 && id3 > 0 && recs.length === 3 && recs.every((r, i) => r.file === want[i]);
    ev("streakStart/stop → whistle takes", ok, ok ? `close ${want[0]}, overlap pool ${want[1]}, far ${want[2]}` : `ids ${id1}/${id2}/${id3}, files ${recs.map((r) => r.file).join(",")}`);
    battleSfx.streakStop(id1);
    battleSfx.streakStop(id2);
    battleSfx.streakStop(id3);
  }
  {
    battleSfx.setEmitter("emp", true, NEAR.x, NEAR.y);
    battleSfx.setEmitter("gravitron", true, NEAR.x, NEAR.y);
    battleSfx.setBoots(true, NEAR.x, NEAR.y);
    await sleep(300);
    const log = battleSfx.spatialEvents().filter((e) => e.kind === "loop");
    const byVoice = new Map(log.map((e) => [e.voice, e]));
    const d = dOf(NEAR);
    const checks = [
      ["emp", VOICE_FILES.empLoop, Math.max(blastGain(d, false), 0.3) * 0.34],
      ["gravitron", VOICE_FILES.gravitronLoop, Math.max(blastGain(d, false), 0.12) * 0.55],
      ["boots", VOICE_FILES.bootsLoop, Math.max(blastGain(d, false), 0.2) * 0.5]
    ];
    let ok = true;
    const detail = [];
    for (const [voice, file, gain] of checks) {
      const e = byVoice.get(voice);
      if (!e || e.file !== file || !approx(e.gain, gain)) {
        ok = false;
        detail.push(`${voice}: ${e ? `${e.file}@${e.gain.toFixed(3)}` : "no log entry"} ≠ ${file}@${gain.toFixed(3)}`);
      }
    }
    const loopFiles = loopsStarted.map((r) => r.file);
    for (const [, file] of checks)
      if (!loopFiles.includes(file)) {
        ok = false;
        detail.push(`${file} never started`);
      }
    ev("setEmitter emp/gravitron + setBoots loops", ok, ok ? "all three loops started on their files at their ruled gains (spatial log)" : detail.join("; "));
    battleSfx.setEmitter("emp", false);
    battleSfx.setEmitter("gravitron", false);
    battleSfx.setBoots(false);
  }
  const synthChecks = [
    ["phase('touchdown') stinger", () => battleSfx.phase("touchdown"), 0],
    ["phase('contact') stinger", () => battleSfx.phase("contact"), 0],
    ["phase('weapons-free') stinger", () => battleSfx.phase("weapons-free"), 0],
    ["tracer('crack')", () => battleSfx.tracer("crack", NEAR.x, NEAR.y), 120],
    ["tracer('snipe')", () => battleSfx.tracer("snipe", NEAR.x, NEAR.y), 120],
    ["tracer('turret')", () => battleSfx.tracer("turret", NEAR.x, NEAR.y), 120],
    ["impact(metal)", () => battleSfx.impact(NEAR.x, NEAR.y, true), 0],
    ["impact(soft)", () => battleSfx.impact(NEAR.x, NEAR.y, false), 0],
    ["dropship()", () => battleSfx.dropship(), 0],
    ["flankCrash()", () => battleSfx.flankCrash(), 0],
    ["orderAccepted()", () => battleSfx.orderAccepted(), 0],
    ["orderRejected()", () => battleSfx.orderRejected(), 0],
    ["ping()", () => battleSfx.ping(), 0],
    ["blip()", () => battleSfx.blip(), 0],
    ["uiClick() → sound.click()", () => battleSfx.uiClick(), 0],
    ["victor(true)", () => battleSfx.victor(true), 0],
    ["victor(false)", () => battleSfx.victor(false), 0]
  ];
  for (const [name, fn, waitMs] of synthChecks) {
    if (waitMs)
      await sleep(waitMs);
    const o0 = oscStarts, b0 = bufStarts;
    fn();
    await sleep(120);
    const started = oscStarts - o0 + (bufStarts - b0);
    ev(name, started > 0, started > 0 ? `${started} node starts (osc ${oscStarts - o0}, noise ${bufStarts - b0})` : "no oscillator/noise source started");
  }
  {
    const bent = plays.filter((p) => p.rate !== null && p.rate !== 1);
    ev("no playback-rate bending on any file", bent.length === 0, bent.length === 0 ? `${plays.length} file plays, all rate 1 (or unset)` : `${bent.length} plays with rate ≠ 1`);
  }
  let commandsChecked = 0;
  const resolvedPairs = new Set;
  const producedFiles = new Set;
  let motorOk = true;
  const motorDetail = [];
  const races = [null, "draconians", "nephilim", "grays", "ashtar", "annunaki", "watchers", "unbound"];
  for (const race of races) {
    for (const source of ["battery", "fuel"]) {
      for (const machine of ["buggy", "ship"]) {
        for (const moving of [false, true]) {
          for (const ear of [1, 0.5]) {
            const cmd = engineVoiceCommand({ running: true, race, source, moving, earshot01: ear, machine });
            commandsChecked++;
            if (cmd.file && cmd.pair) {
              resolvedPairs.add(cmd.pair.id);
              producedFiles.add(cmd.file);
              const want = cmd.pair.gain * ear * MOTOR_VOLUME;
              if (cmd.gain !== want) {
                motorOk = false;
                motorDetail.push(`${cmd.pair.id}/${cmd.state}@ear${ear}: ${cmd.gain} ≠ ${want}`);
              }
              const wantFile = moving ? cmd.pair.fullFile : cmd.pair.idleFile;
              if (cmd.file !== wantFile) {
                motorOk = false;
                motorDetail.push(`${cmd.pair.id}: file ${cmd.file} ≠ ${wantFile}`);
              }
            }
          }
        }
      }
    }
  }
  for (const p of ALL_ENGINE_PAIRS)
    if (!resolvedPairs.has(p.id)) {
      motorOk = false;
      motorDetail.push(`pair ${p.id} never resolved by any command`);
    }
  for (const f of ALL_ENGINE_FILES)
    if (!producedFiles.has(f)) {
      motorOk = false;
      motorDetail.push(`file ${f} never produced by any command`);
    }
  const silences = [
    ["not running", engineVoiceCommand({ running: false, race: "draconians", source: "fuel", moving: true, earshot01: 1 })],
    ["earshot 0", engineVoiceCommand({ running: true, race: "draconians", source: "fuel", moving: true, earshot01: 0 })],
    ["unbound fuel seat (blank by the owner's word)", engineVoiceCommand({ running: true, race: "unbound", source: "fuel", moving: true, earshot01: 1 })]
  ];
  for (const [name, cmd] of silences) {
    if (cmd.file !== null || cmd.gain !== 0) {
      motorOk = false;
      motorDetail.push(`silence '${name}' not silent: ${cmd.file}@${cmd.gain}`);
    }
  }
  if (MOTOR_VOLUME !== 0.5) {
    motorOk = false;
    motorDetail.push(`MOTOR_VOLUME is ${MOTOR_VOLUME}, not 0.5`);
  }
  const motors = {
    pairsChecked: ALL_ENGINE_PAIRS.length,
    commandsChecked,
    ok: motorOk,
    detail: motorOk ? `${commandsChecked} commands across every race × source × machine × state × earshot: gain === pair.gain × earshot × 0.5 exactly; all ${ALL_ENGINE_PAIRS.length} pairs reachable, all ${ALL_ENGINE_FILES.length} files produced; designed silences silent` : motorDetail.join("; ")
  };
  if (!motorOk)
    failures.push(`motors: ${motorDetail.join("; ")}`);
  OscillatorNode.prototype.start = oscStart;
  AudioBufferSourceNode.prototype.start = bufStart;
  const gaps = [
    "Seeker tone, hard-lock tone, overheat alarm: NO cast recording exists — these cues are visual-only in the game today (recon finding, carried from the checkpoint). Inventory entries, not bench failures.",
    "voice-step-a.m4a / voice-step-b.m4a sit in public/audio/sfx but belong to step-voice.ts (footsteps), not the battle-sfx map — outside this bench's battle inventory."
  ];
  return { pass: failures.length === 0, failures, files, events, motors, gaps };
}

// bench/spryte/main.ts
var mode = new URLSearchParams(location.search).get("mode") ?? "parity";
window.__bench = { mode, status: "loading", done: false, results: null, error: null };
var setStatus = (s) => {
  window.__bench.status = s;
  const el = document.getElementById("status");
  if (el)
    el.textContent = `${mode}: ${s}`;
};
var finish = (results) => {
  window.__bench.results = results;
  window.__bench.done = true;
  setStatus("done");
};
var fail = (e) => {
  window.__bench.error = e instanceof Error ? `${e.message}
${e.stack}` : String(e);
  window.__bench.done = true;
  setStatus("error");
};
async function post(name, body, type) {
  try {
    await fetch(`/__${type}?name=${encodeURIComponent(name)}`, { method: "POST", body });
  } catch {}
}
function canvases() {
  const a = document.getElementById("cv-current");
  const b = document.getElementById("cv-spryte");
  return { a, b };
}
async function parity() {
  const atS = Number(new URLSearchParams(location.search).get("at") ?? 95);
  setStatus("loading images");
  const store = await loadImages();
  const field = buildField("battle");
  const bg = bakeBackground(field);
  const art = makeCachedArt();
  setStatus(`stepping to T=${atS}`);
  stepTo(field, atS, true);
  const frame = buildFrame(field, store);
  const { a, b } = canvases();
  const cur = makeCanvasRenderer(a, bg, store, art);
  cur.draw(frame);
  const spr = await makeSpryteRenderer(b, bg, store, art);
  spr.draw(frame);
  const cap = (src) => {
    const cv = document.createElement("canvas");
    cv.width = VIEW_W;
    cv.height = VIEW_H;
    cv.getContext("2d").drawImage(src, 0, 0);
    return cv;
  };
  const capA = cap(a), capB = cap(b);
  const da = capA.getContext("2d").getImageData(0, 0, VIEW_W, VIEW_H).data;
  const db = capB.getContext("2d").getImageData(0, 0, VIEW_W, VIEW_H).data;
  let diffPx = 0, sumDelta = 0, maxDelta = 0;
  const total = VIEW_W * VIEW_H;
  for (let i = 0;i < da.length; i += 4) {
    let pxMax = 0;
    for (let ch = 0;ch < 3; ch++) {
      const d = Math.abs(da[i + ch] - db[i + ch]);
      sumDelta += d;
      if (d > pxMax)
        pxMax = d;
    }
    if (pxMax > maxDelta)
      maxDelta = pxMax;
    if (pxMax > 8)
      diffPx++;
  }
  const results = {
    mode: "parity",
    atS,
    entities: frame.entities.length,
    entitiesWithDomes: frame.entities.filter((e) => e.dome).length,
    tracers: frame.tracers.length,
    scorches: frame.scorches.length,
    spryteBackend: spr.backend,
    pixelsTotal: total,
    pixelsDifferingGt8: diffPx,
    pctDiffering: diffPx / total * 100,
    meanChannelDelta: sumDelta / (total * 3),
    maxChannelDelta: maxDelta
  };
  const blob = (cv) => new Promise((r) => cv.toBlob(r, "image/png"));
  const ba = await blob(capA), bb = await blob(capB);
  const tag = atS === 95 ? "parity" : `parity-at${atS}`;
  if (ba)
    await post(`${tag}-current`, ba, "shot");
  if (bb)
    await post(`${tag}-spryte`, bb, "shot");
  await post(tag, JSON.stringify(results, null, 2), "result");
  finish(results);
}
var median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 0;
};
var p95 = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))] ?? 0;
};
function runConfig(renderer, field, snap, store, seconds) {
  restore(field, snap);
  return new Promise((resolve) => {
    const samples = [];
    const entCounts = [];
    let last = performance.now();
    const start = last;
    const warmUntil = start + 2000;
    let acc = 0, measFrames = 0, measSecs = 0;
    const loop = (now) => {
      const el = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      acc += el;
      while (acc >= 1 / 60) {
        step(field, 1 / 60, true);
        acc -= 1 / 60;
      }
      const frame = buildFrame(field, store);
      const t0 = performance.now();
      renderer.draw(frame);
      const cpu = performance.now() - t0;
      if (now > warmUntil) {
        samples.push(cpu);
        entCounts.push(frame.entities.length);
        measFrames++;
        measSecs += el;
      }
      if (now - start < seconds * 1000)
        requestAnimationFrame(loop);
      else
        resolve({
          frameCpuMedianMs: median(samples),
          frameCpuP95Ms: p95(samples),
          sustainedFps: measSecs > 0 ? measFrames / measSecs : 0,
          framesMeasured: measFrames,
          entitiesMedian: median(entCounts)
        });
    };
    requestAnimationFrame(loop);
  });
}
async function perf() {
  setStatus("loading images");
  const store = await loadImages();
  const art = makeCachedArt();
  const { a, b } = canvases();
  const results = [];
  const densities = ["battle", "swarm"];
  const fields = new Map;
  for (const density of densities) {
    setStatus(`preroll ${density} to T=75`);
    await new Promise((r) => setTimeout(r, 350));
    const field = buildField(density);
    const bg = bakeBackground(field);
    stepTo(field, 75, false);
    const snap = snapshot(field);
    const cur = makeCanvasRenderer(a, bg, store, art);
    const spr = await makeSpryteRenderer(b, bg, store, art);
    fields.set(density, { field, snap, cur, spr });
  }
  setStatus("measuring");
  for (let round = 0;round < 3; round++) {
    for (const density of densities) {
      const { field, snap, cur, spr } = fields.get(density);
      for (const renderer of [cur, spr]) {
        setStatus(`measuring ${renderer.name}/${density} round ${round + 1}`);
        const r = await runConfig(renderer, field, snap, store, 12);
        results.push({ renderer: renderer.name, backend: renderer.backend, density, round: round + 1, ...r });
      }
    }
  }
  const summary = { mode: "perf", cpuThrottleRate: window.__throttle ?? null, configs: results };
  await post("perf", JSON.stringify(summary, null, 2), "result");
  finish(summary);
}
async function main() {
  try {
    if (mode === "parity")
      await parity();
    else if (mode === "perf")
      await perf();
    else if (mode === "sound") {
      setStatus("running soundcheck");
      const r = await runSoundcheck();
      await post("sound", JSON.stringify(r, null, 2), "result");
      finish(r);
    } else
      fail(new Error(`unknown mode ${mode}`));
  } catch (e) {
    fail(e);
  }
}
main();
