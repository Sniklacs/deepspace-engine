// SITE TERRAIN FRAMES — proof renders of the height truth itself.
// Not product art: this rasterizes game/ground/site-terrain.ts (the
// exact functions the game will sample) into PNGs so the forms can be
// EYEBALLED against the Art Law before anyone calls them done:
//   · section-<zone>.png — the whole 1-mile section, top-down hillshade
//     (NW light), glow tinted, deposit rings marked: the map read.
//   · ground-<zone>.png  — one deposit patch at ground level: a
//     perspective mesh from a standing camera (eye ≈ ground + 7 m at
//     the patch's south edge, looking north across the dig point).
// Run: cd site && bun flow-check/site-terrain-frames.ts
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import {
  siteDepositForm,
  siteFormForZone,
  siteGlowAt,
  siteSectionGlowAt,
  siteSectionHeightAt,
  siteStampHeightAt,
} from "../src/game/ground/site-terrain";
import { sectionDeposits } from "../src/game/site-sections";
import { getZone } from "../src/game/zones";
import type { Zone } from "../src/game/types";

// ---- minimal PNG encoder (stdlib only) ------------------------------------
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(width: number, height: number, rgb: Uint8Array): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 3)] = 0;
    Buffer.from(rgb.buffer, y * width * 3, width * 3).copy(raw, y * (1 + width * 3) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 6 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

type RGB = [number, number, number];
const mix = (a: RGB, b: RGB, t: number): RGB => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];
const GLOW_TINT: Record<string, RGB> = {
  "ember-field": [255, 106, 26],
  "artifact-dig": [255, 214, 130],
  "chipset-slabs": [140, 240, 255],
  "ruin-field": [200, 200, 200],
};
/** Earth palette by height (the satellite's little brother: dry lowland
 *  → pale worked high ground), hillshaded NW. */
function earthColor(h: number, shade: number): RGB {
  const low: RGB = [96, 78, 58];
  const mid: RGB = [138, 116, 86];
  const high: RGB = [178, 158, 128];
  let c = h < 0 ? mix(low, mid, Math.min(1, (h + 3) / 3)) : mix(mid, high, Math.min(1, h / 3.4));
  const s = 0.45 + shade * 0.75;
  return [Math.min(255, c[0] * s), Math.min(255, c[1] * s), Math.min(255, c[2] * s)];
}
function shadeAt(hAt: (x: number, z: number) => number, x: number, z: number, step: number): number {
  const dx = hAt(x + step, z) - hAt(x - step, z);
  const dz = hAt(x, z + step) - hAt(x, z - step);
  // NW light: slopes facing north-west brighten.
  return Math.min(1, Math.max(0, 0.55 + (-dx - dz) * 0.16));
}

// ---- top-down section frame -------------------------------------------------
function sectionFrame(zone: Zone): Buffer {
  const W = 620;
  const deps = sectionDeposits(zone);
  const hAt = (x: number, z: number) => siteSectionHeightAt(zone, deps, x, z);
  const gAt = (x: number, z: number) => siteSectionGlowAt(zone, deps, x, z);
  const rgb = new Uint8Array(W * W * 3);
  const half = 830;
  const mPerPx = (half * 2) / W;
  for (let py = 0; py < W; py++) {
    for (let px = 0; px < W; px++) {
      const x = (px / W - 0.5) * half * 2;
      const z = (0.5 - py / W) * half * 2;
      const h = hAt(x, z);
      let c = earthColor(h, shadeAt(hAt, x, z, mPerPx * 1.5));
      const g = gAt(x, z);
      if (g > 0.02) c = mix(c, GLOW_TINT[siteFormForZone(zone)], Math.min(1, g * 0.95));
      // Deposit rings: the section's own dig points, marked.
      for (const d of deps) {
        const dd = Math.hypot(x - d.x, z - d.z);
        if (dd > 26 && dd < 30) c = [240, 240, 235];
      }
      const i = (py * W + px) * 3;
      rgb[i] = c[0]; rgb[i + 1] = c[1]; rgb[i + 2] = c[2];
    }
  }
  return png(W, W, rgb);
}

// ---- ground-level frame (one deposit patch) ---------------------------------
function groundFrame(zone: Zone, depIdx: number): Buffer {
  const W = 768;
  const H = 432;
  const deps = sectionDeposits(zone);
  const dep = deps[depIdx];
  const form = siteDepositForm(dep.kind);
  const seedKey = `${zone.id}:dep:${depIdx}`;
  const hAt = (lx: number, lz: number) => siteStampHeightAt(seedKey, form, lx, lz);
  const gAt = (lx: number, lz: number) => siteGlowAt(seedKey, form, lx, lz);
  const rgb = new Uint8Array(W * H * 3);
  // Sky: dusk gradient.
  for (let y = 0; y < H; y++) {
    const t = y / H;
    const c: RGB = [Math.round(38 + t * 60), Math.round(34 + t * 44), Math.round(52 + t * 40)];
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      rgb[i] = c[0]; rgb[i + 1] = c[1]; rgb[i + 2] = c[2];
    }
  }
  // Camera INSIDE the patch, south of the dig point, eye 5 m over the
  // local ground, looking north across the deposit — a standing
  // commander's read of the ground at his feet, not a flyover.
  const camZ = -72;
  const camY = hAt(0, camZ) + 5;
  const horizon = H * 0.40;
  const focal = H * 1.05;
  const put = (sx: number, sy: number, c: RGB) => {
    const x = Math.round(sx);
    const y = Math.round(sy);
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    const i = (y * W + x) * 3;
    rgb[i] = c[0]; rgb[i + 1] = c[1]; rgb[i + 2] = c[2];
  };
  // Mesh rows far → near with DISTANCE-ADAPTIVE density (rows and
  // columns tighten as they approach the camera) so the foreground
  // keeps its relief instead of smearing into a wash.
  for (let zi = 95; zi > camZ + 4; ) {
    const dist = Math.max(4, zi - camZ);
    const dz = Math.min(3, Math.max(0.7, dist * 0.02));
    const dx = Math.min(2.4, Math.max(0.7, dist * 0.005));
    for (let x = -120; x <= 120; x += dx) {
      const h = hAt(x, zi);
      const sx = W / 2 + (x * focal) / dist;
      const sy = horizon + ((camY - h) * focal) / dist;
      const cellH = Math.min(34, Math.max(1, (dz * focal) / dist));
      const cellW = Math.max(1, (dx * focal) / dist);
      let c = earthColor(h, shadeAt(hAt, x, zi, 2));
      const g = gAt(x, zi);
      if (g > 0.02) c = mix(c, GLOW_TINT[form], Math.min(1, g * 0.95));
      for (let dy = 0; dy < cellH; dy++) for (let ddx = 0; ddx < cellW; ddx++) put(sx + ddx, sy + dy, c);
    }
    zi -= dz;
  }
  return png(W, H, rgb);
}

const OUT = new URL("./site-terrain-frames/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const CASES: { zoneId: string; depKind: string }[] = [
  { zoneId: "forge-valleys", depKind: "embers" },
  { zoneId: "boneyard", depKind: "relic-dust" },
  { zoneId: "quantum-facility", depKind: "chipsets" },
  { zoneId: "outer-ruins", depKind: "embers" },
];
for (const c of CASES) {
  const zone = getZone(c.zoneId);
  writeFileSync(`${OUT}section-${c.zoneId}.png`, sectionFrame(zone));
  const deps = sectionDeposits(zone);
  const idx = deps.findIndex((d) => d.kind === c.depKind);
  writeFileSync(`${OUT}ground-${c.zoneId}.png`, groundFrame(zone, idx >= 0 ? idx : 0));
  console.log("framed", c.zoneId, "signature", siteFormForZone(zone), "deposit", idx, deps[idx >= 0 ? idx : 0]?.kind);
}
console.log("frames in", OUT);
