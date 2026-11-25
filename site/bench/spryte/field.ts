// field.ts — the bench field: the game's own demo scene, a deterministic
// fixed-step sim, and ONE shared screen-space draw list both renderers
// consume. Same list, two rasterizers — parity is then purely about how
// each rasterizer paints identical numbers.
//
// View: moto g play 2026 fullscreen — 360×802 CSS px at DPR 2, backing
// 720×1604. All draw-list coordinates are BACKING pixels.
// Camera: the checkpoint's standing seat — createPovCamera(0.75, 1.64),
// heading 0, pitch 0.3 (POV_DEFAULTS), south of the field looking north.

import {
  buildDemoScene, mulberry32, sceneTurretKind,
  WORLD_W, WORLD_H,
  type SceneBattle, type SceneUnit,
} from "../../src/game/war/battle-scene-model";
import {
  createPovCamera, projectPoint, groundEllipse, horizonY,
  POV_MAX_DEPTH, type PovCamera,
} from "../../src/game/war/pov-projection";
import {
  facingFor, resolveSprite, raceSpriteKey, sharedSpriteKey, spritePath, sharedSpritePath,
  type SpriteDir,
} from "../../src/game/war/unit-sprites";
import { turretSpriteUrl } from "../../src/game/turret-art";

export const VIEW_W = 720;   // backing px
export const VIEW_H = 1604;  // backing px
export const CSS_W = 360;
export const CSS_H = 802;

export const ATTACKER_RACE = "draconians";
export const DEFENDER_RACE = "chorus";
export const RACES = [ATTACKER_RACE, DEFENDER_RACE] as const;
export const UNIT_KINDS = ["bulwark", "reaver", "longeye", "thunder", "warden"] as const;
export const SPRITE_DIRS: SpriteDir[] = ["front", "back", "side"];
/** Turret kinds the demo scene fields (sceneTurretKind tables). */
export const DEMO_TURRET_KINDS = ["chaingun", "rocket-turret", "thunder-turret", "plasma-lance", "flak-turret"] as const;

export const TURRET_KIND_KEY = (kind: string) => `turretkind|${kind}`;

/** Every image the field can ask for: store key → URL path. */
export function imageManifest(): Map<string, string> {
  const m = new Map<string, string>();
  for (const race of RACES) {
    for (const kind of [...UNIT_KINDS, "turret"]) {
      for (const dir of SPRITE_DIRS) m.set(raceSpriteKey(race, kind, dir), spritePath(race, kind, dir));
    }
  }
  for (const kind of [...UNIT_KINDS, "turret"]) m.set(sharedSpriteKey(kind), sharedSpritePath(kind));
  for (const kind of DEMO_TURRET_KINDS) m.set(TURRET_KIND_KEY(kind), turretSpriteUrl(kind));
  return m;
}

export interface ImageStore {
  img(key: string): HTMLImageElement | null;
  available: ReadonlySet<string>;
}

/** Load the whole manifest; a 404 simply never enters the available set,
 *  exactly like the game's lazy sprite store. */
export async function loadImages(): Promise<ImageStore> {
  const manifest = imageManifest();
  const imgs = new Map<string, HTMLImageElement>();
  const available = new Set<string>();
  await Promise.all([...manifest.entries()].map(([key, url]) => new Promise<void>((done) => {
    const im = new Image();
    im.onload = () => { imgs.set(key, im); available.add(key); done(); };
    im.onerror = () => done();
    im.src = url;
  })));
  return { img: (k) => imgs.get(k) ?? null, available };
}

// ---------------------------------------------------------------------------
// Sim — deterministic, fixed dt, seeded. Pure state, snapshot-able.
// ---------------------------------------------------------------------------

/** mulberry32 with explicit state (snapshot/restore for perf rounds). */
export interface Rng { s: number }
export function rngMake(seed: number): Rng { return { s: seed >>> 0 }; }
export function rngNext(r: Rng): number {
  r.s = (r.s + 0x6d2b79f5) | 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const SPEED: Record<string, number> = { bulwark: 0.028, reaver: 0.04, longeye: 0.03, thunder: 0.016, warden: 0.03, turret: 0 };
const FIRE_INTERVAL: Record<string, number> = { bulwark: 0.5, reaver: 0.35, longeye: 1.4, thunder: 2.2, warden: 0.6 };
const ENGAGE_R = 0.5;
const FIRE_FROM_S = 75; // doctrine: first contact T+75 — no fire before it
const TURRET_RANGE = 0.9;
const TURRET_INTERVAL = 1.6;

export interface SimUnit {
  id: string; side: "attacker" | "defender"; kind: string;
  x: number; y: number; tx: number; ty: number;
  hp01: number; enterAtS: number;
  state: "staging" | "advancing" | "holding" | "engaged" | "dead";
  heading: number; nextFireS: number; phase: number;
  shield01: number; shieldMax: number;
}
export interface SimTurret { id: string; side: "attacker" | "defender"; kind: string; x: number; y: number; hp01: number; nextFireS: number }
export interface Tracer { x1: number; y1: number; x2: number; y2: number; kind: "slug" | "beam"; color: string; life: number; maxLife: number }
export interface Shell { x1: number; y1: number; x2: number; y2: number; t: number; dur: number; target: SimUnit }
export interface Flash { x: number; y: number; life: number; maxLife: number; big: boolean }
export interface Bloom { x: number; y: number; life: number; maxLife: number }
export interface Scorch { x: number; y: number; r: number }

export interface Field {
  scene: SceneBattle;
  cam: PovCamera;
  units: SimUnit[];
  turrets: SimTurret[];
  tracers: Tracer[]; shells: Shell[]; flashes: Flash[]; blooms: Bloom[]; scorches: Scorch[];
  rng: Rng;
  t: number;
  density: "battle" | "swarm";
}

function simUnitFrom(u: SceneUnit, dx = 0, dy = 0, dEnter = 0): SimUnit {
  return {
    id: u.id, side: u.side, kind: u.kind,
    x: u.x + dx, y: u.y + dy, tx: u.tx + dx, ty: u.ty + dy,
    hp01: 1, enterAtS: u.enterAtS + dEnter,
    state: "staging", heading: u.side === "attacker" ? -Math.PI / 2 : Math.PI / 2,
    nextFireS: 0, phase: 0, shield01: 0, shieldMax: 0,
  };
}

// ---------------------------------------------------------------------------
// Chunked construction — the phone bench builds fields on a live page.
// One-shot construction was never the freeze (buildField measures ~2 ms);
// the freeze is the stepTo(75) pre-roll (see rollTo in phone.ts). But the
// whole setup sits behind one "Building…" chip, so construction exists in
// a chunked form too: one demo copy per chunk, progress in entities
// (units + turrets). buildField() drains the same chunks synchronously —
// identical field, identical rng/jitter consumption order.
// ---------------------------------------------------------------------------

export const SWARM_COPIES = 20;

interface FieldBuild {
  scene: SceneBattle;
  cam: PovCamera;
  rng: Rng;
  jr: (() => number) | null;
  units: SimUnit[];
  turrets: SimTurret[];
  copies: number;    // demo copies to build (1 = battle)
  unitCap: number;   // stop adding units at this count (Infinity = all)
  countUnits: boolean; // progress counts units only (cap test) vs entities
  nextCopy: number;
  density: "battle" | "swarm";
  total: number;     // progress denominator, in the counted unit
}

function fieldBuildStart(density: "battle" | "swarm", unitCap = Infinity, countUnits = false): FieldBuild {
  const scene = buildDemoScene(0);
  const copies = density === "battle" ? 1 : SWARM_COPIES;
  const totalUnits = Math.min(unitCap, scene.units.length * copies);
  const copiesNeeded = Math.max(1, Math.ceil(totalUnits / scene.units.length));
  return {
    scene,
    cam: createPovCamera(0.75, 1.64),
    rng: rngMake(scene.seed ^ 0xb00b5),
    jr: density === "swarm" ? mulberry32(scene.seed ^ 0x5eed) : null,
    units: [], turrets: [],
    copies: copiesNeeded,
    unitCap,
    countUnits,
    nextCopy: 0,
    density,
    total: countUnits ? totalUnits : totalUnits + scene.turrets.length * copiesNeeded,
  };
}

/** Build one demo copy; returns entities built so far (units + turrets). */
function fieldBuildChunk(b: FieldBuild): number {
  const k = b.nextCopy++;
  const { scene } = b;
  if (!b.jr) {
    for (const u of scene.units) { if (b.units.length < b.unitCap) b.units.push(simUnitFrom(u)); }
    for (const tr of scene.turrets) b.turrets.push({ id: tr.id, side: tr.side, kind: sceneTurretKind(tr), x: tr.x, y: tr.y, hp01: 1, nextFireS: FIRE_FROM_S });
  } else {
    // SWARM copy: seeded lane jitter, staggered entry — same jr draw
    // order (jx, then jy, per copy) as the original one-shot loop.
    const jx = (b.jr() - 0.5) * 0.6, jy = (b.jr() - 0.5) * 0.12;
    for (const u of scene.units) {
      if (b.units.length >= b.unitCap) break;
      const su = simUnitFrom(u, jx, jy, (k % 5) * 2);
      su.id = `${u.id}x${k}`;
      b.units.push(su);
    }
    for (const tr of scene.turrets) {
      b.turrets.push({ id: `${tr.id}x${k}`, side: tr.side, kind: sceneTurretKind(tr), x: tr.x + jx, y: tr.y + jy, hp01: 1, nextFireS: FIRE_FROM_S });
    }
  }
  return b.units.length + b.turrets.length;
}

function fieldBuildFinish(b: FieldBuild): Field {
  const { units, turrets, rng } = b;
  for (const u of units) { u.phase = rngNext(rng) * Math.PI * 2; u.nextFireS = FIRE_FROM_S + rngNext(rng) * (FIRE_INTERVAL[u.kind] ?? 0.5); }
  return { scene: b.scene, cam: b.cam, units, turrets, tracers: [], shells: [], flashes: [], blooms: [], scorches: [], rng, t: 0, density: b.density };
}

export function buildField(density: "battle" | "swarm"): Field {
  const b = fieldBuildStart(density);
  while (b.nextCopy < b.copies) fieldBuildChunk(b);
  return fieldBuildFinish(b);
}

export type BuildProgress = (built: number, total: number) => void;
const nextPaint = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/** Drain a build one copy per frame, reporting progress after each. */
async function drainBuild(b: FieldBuild, onProgress?: BuildProgress): Promise<Field> {
  onProgress?.(0, b.total);
  while (b.nextCopy < b.copies) {
    const entities = fieldBuildChunk(b);
    onProgress?.(b.countUnits ? b.units.length : entities, b.total);
    if (b.nextCopy < b.copies) await nextPaint();
  }
  return fieldBuildFinish(b);
}

/** Chunked buildField — same field, built across frames. */
export function buildFieldChunked(density: "battle" | "swarm", onProgress?: BuildProgress): Promise<Field> {
  return drainBuild(fieldBuildStart(density), onProgress);
}

/** Chunked capped build (cap test): swarm-family copies (seeded jitter,
 *  staggered entry) truncated to exactly `unitCap` units, plus the
 *  turrets of the copies touched. Progress counts units. */
export function buildCountChunked(unitCap: number, onProgress?: BuildProgress): Promise<Field> {
  return drainBuild(fieldBuildStart("swarm", unitCap, true), onProgress);
}

export interface FieldSnapshot { units: SimUnit[]; turrets: SimTurret[]; scorches: Scorch[]; rngS: number; t: number }
export function snapshot(f: Field): FieldSnapshot {
  return JSON.parse(JSON.stringify({ units: f.units, turrets: f.turrets, scorches: f.scorches, rngS: f.rng.s, t: f.t })) as FieldSnapshot;
}
export function restore(f: Field, s: FieldSnapshot): void {
  const c = JSON.parse(JSON.stringify(s)) as FieldSnapshot;
  f.units = c.units; f.turrets = c.turrets; f.scorches = c.scorches; f.rng.s = c.rngS; f.t = c.t;
  f.tracers = []; f.shells = []; f.flashes = []; f.blooms = [];
}

/** Advance the sim by dt (one fixed step). FX generation can be skipped
 *  during pre-roll (transient lists would be discarded anyway). */
export function step(f: Field, dt: number, genFx = true): void {
  f.t += dt;
  const t = f.t;
  const { units, rng } = f;
  // spatial grid, cell 0.5 — neighbour queries for engage/cover/target
  const grid = new Map<string, SimUnit[]>();
  const cell = (v: number) => Math.floor(v / 0.5);
  for (const u of units) {
    if (u.state === "dead") continue;
    const k = `${cell(u.x)},${cell(u.y)}`;
    const arr = grid.get(k); if (arr) arr.push(u); else grid.set(k, [u]);
  }
  const near = (u: SimUnit, r: number, foe: boolean): SimUnit[] => {
    const out: SimUnit[] = [];
    const cx = cell(u.x), cy = cell(u.y);
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
      const arr = grid.get(`${gx},${gy}`); if (!arr) continue;
      for (const v of arr) {
        if (v === u || v.state === "dead") continue;
        if (foe ? v.side === u.side : v.side !== u.side) continue;
        const d = Math.hypot(v.x - u.x, v.y - u.y);
        if (d <= r) out.push(v);
      }
    }
    return out;
  };
  const nearest = (u: SimUnit, r: number): SimUnit | null => {
    let best: SimUnit | null = null, bd = Infinity;
    for (const v of near(u, r, true)) { const d = Math.hypot(v.x - u.x, v.y - u.y); if (d < bd) { bd = d; best = v; } }
    return best;
  };

  for (const u of units) {
    if (u.state === "dead") continue;
    if (t < u.enterAtS) { u.state = "staging"; continue; }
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
        u.x += (dx / dist) * mv; u.y += (dy / dist) * mv;
        u.heading = Math.atan2(dy, dx);
      } else {
        u.state = "holding";
        u.heading = u.side === "attacker" ? -Math.PI / 2 : Math.PI / 2;
      }
    }
    // warden cover → shield pool (oscillates, as the scene's refresh does)
    const covered = u.kind !== "warden" && near(u, 0.2, false).some((v) => v.kind === "warden");
    u.shieldMax = covered ? 0.5 : 0;
    u.shield01 = covered ? u.shieldMax * (0.6 + 0.4 * Math.sin(t * 1.7 + u.phase)) : 0;
    // fire
    if (target && t >= FIRE_FROM_S && t >= u.nextFireS) {
      u.nextFireS = t + (FIRE_INTERVAL[u.kind] ?? 0.5) * (0.85 + rngNext(rng) * 0.3);
      if (u.kind === "thunder") {
        f.shells.push({ x1: u.x, y1: u.y, x2: target.x, y2: target.y, t: 0, dur: 0.12, target });
        if (genFx) f.flashes.push({ x: u.x, y: u.y, life: 0.09, maxLife: 0.09, big: true });
      } else {
        target.hp01 -= 0.01 + rngNext(rng) * 0.04;
        if (genFx) {
          f.tracers.push({
            x1: u.x, y1: u.y, x2: target.x, y2: target.y,
            kind: u.kind === "longeye" ? "beam" : "slug",
            color: u.kind === "longeye" ? "#7dd3fc" : "#ffd9a0",
            life: 0.09, maxLife: 0.09,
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
    if (t < FIRE_FROM_S || t < tr.nextFireS) continue;
    // nearest enemy unit in range (turrets are few — linear scan is fine)
    let best: SimUnit | null = null, bd = Infinity;
    for (const u of units) {
      if (u.side === tr.side || u.state === "dead" || u.state === "staging") continue;
      const d = Math.hypot(u.x - tr.x, u.y - tr.y);
      if (d <= TURRET_RANGE && d < bd) { bd = d; best = u; }
    }
    if (best) {
      tr.nextFireS = t + TURRET_INTERVAL;
      best.hp01 -= 0.02;
      if (genFx) {
        f.tracers.push({ x1: tr.x, y1: tr.y, x2: best.x, y2: best.y, kind: "slug", color: "#ffd9a0", life: 0.09, maxLife: 0.09 });
        f.flashes.push({ x: tr.x, y: tr.y, life: 0.06, maxLife: 0.06, big: false });
      }
      if (best.hp01 <= 0 && best.state !== "dead") { best.state = "dead"; f.scorches.push({ x: best.x, y: best.y, r: 0.028 }); }
    } else {
      tr.nextFireS = t + 0.25;
    }
  }
  // shells in flight
  for (let i = f.shells.length - 1; i >= 0; i--) {
    const sh = f.shells[i];
    sh.t += dt / sh.dur;
    if (sh.t >= 1) {
      f.shells.splice(i, 1);
      const tgt = sh.target;
      if (tgt.state !== "dead") {
        tgt.hp01 -= 0.03 + rngNext(rng) * 0.04;
        if (tgt.hp01 <= 0) { tgt.state = "dead"; f.scorches.push({ x: tgt.x, y: tgt.y, r: 0.028 }); }
      }
      if (genFx) f.blooms.push({ x: sh.x2, y: sh.y2, life: 0.5, maxLife: 0.5 });
    }
  }
  // age FX
  const age = <T extends { life: number }>(arr: T[]) => { for (let i = arr.length - 1; i >= 0; i--) { arr[i].life -= dt; if (arr[i].life <= 0) arr.splice(i, 1); } };
  age(f.tracers); age(f.flashes); age(f.blooms);
}

export function stepTo(f: Field, tEnd: number, genFx = true): void {
  const dt = 1 / 60;
  while (f.t < tEnd - 1e-9) step(f, Math.min(dt, tEnd - f.t), genFx);
}

// ---------------------------------------------------------------------------
// Draw list — BattleScene's POV per-entity math, projected ONCE.
// ---------------------------------------------------------------------------

export const POV_UNIT_H: Record<string, number> = {
  bulwark: 0.04, reaver: 0.037, longeye: 0.03, thunder: 0.056,
  warden: 0.05, dropship: 0.085, turret: 0.046,
};
export const SIDE_COLOR: Record<string, string> = { attacker: "#34d399", defender: "#ef4444" };

export interface EntSprite { key: string; sx: number; topY: number; w: number; h: number; flip: boolean; alpha: number }
export interface EntDome { cx: number; cy: number; r: number; fillAlpha: number; strokeAlpha: number }
export interface EntRing { sx: number; sy: number; rx: number; ry: number; color: string; width: number; alpha: number; dashed: boolean }
export interface EntBar { x: number; y: number; w: number; frac: number; color: string }
export interface EntityDraw {
  depth: number;
  shadow: { sx: number; sy: number; rx: number; ry: number } | null;
  sprite: EntSprite | null;
  glyph: { sx: number; sy: number; r: number; color: string } | null;
  dome: EntDome | null;
  ring: EntRing | null;
  bars: EntBar[];
}
export interface TracerDraw { x1: number; y1: number; x2: number; y2: number; kind: "slug" | "beam"; color: string; alpha: number; lwF: number }
export interface DotDraw { sx: number; sy: number; r: number; alpha: number }
export interface FrameList {
  t: number;
  scorches: { sx: number; sy: number; rx: number; ry: number }[];
  entities: EntityDraw[];
  tracers: TracerDraw[];
  shells: DotDraw[];
  flashes: DotDraw[];
  blooms: DotDraw[];
}

const P = (cam: PovCamera, wx: number, wy: number, wz = 0) => projectPoint(cam, VIEW_W, VIEW_H, wx, wy, wz);

export function buildFrame(f: Field, store: ImageStore): FrameList {
  const { cam } = f;
  const t = f.t;
  const tMs = t * 1000;
  const frame: FrameList = { t, scorches: [], entities: [], tracers: [], shells: [], flashes: [], blooms: [] };
  for (const sc of f.scorches) {
    const e = groundEllipse(cam, VIEW_W, VIEW_H, sc.x, sc.y, sc.r);
    if (e) frame.scorches.push({ sx: e.sx, sy: e.sy, rx: e.rx, ry: e.ry });
  }
  const pushUnit = (u: SimUnit) => {
    if (u.state === "dead") return;
    const feet = P(cam, u.x, u.y, 0);
    if (!feet.visible || feet.depth > POV_MAX_DEPTH + 0.4) return;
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
    const ent: EntityDraw = { depth: feet.depth, shadow: ge ? { sx: ge.sx, sy: ge.sy, rx: ge.rx, ry: ge.ry } : null, sprite: null, glyph: null, dome: null, ring: null, bars: [] };
    const topY = feet.sy - sprH;
    if (img) {
      ent.sprite = { key: resolved!.key, sx: feet.sx, topY, w: sprW, h: sprH, flip, alpha: staging ? 0.35 : 1 };
    } else {
      ent.glyph = { sx: feet.sx, sy: feet.sy - sprH * 0.4, r: Math.max(3, sprH * 0.32), color: SIDE_COLOR[u.side] };
    }
    if (staging) {
      if (ge) ent.ring = { sx: ge.sx, sy: ge.sy, rx: ge.rx + 2, ry: ge.ry + 2, color: SIDE_COLOR[u.side], width: 1.5, alpha: 0.8, dashed: true };
      frame.entities.push(ent);
      return;
    }
    const sh01 = u.shield01, shMax = u.shieldMax;
    if (sh01 > 0.01 && shMax > 0) {
      const flick = 0.55 + 0.45 * Math.sin(tMs / 1000 * 6 + u.x * 40 + u.y * 30);
      const frac = sh01 / shMax;
      ent.dome = {
        cx: feet.sx, cy: feet.sy - sprH * 0.45, r: Math.max(sprW, sprH) * 0.78,
        fillAlpha: (0.22 + 0.5 * frac) * flick, strokeAlpha: (0.32 + 0.45 * frac) * flick,
      };
    }
    if (ge) {
      ent.ring = {
        sx: ge.sx, sy: ge.sy, rx: ge.rx + 3, ry: ge.ry + 2,
        color: SIDE_COLOR[u.side], width: Math.max(1.2, sprH * 0.02),
        alpha: u.state === "engaged" ? 0.7 + 0.3 * Math.sin(tMs / 130) : 0.9, dashed: false,
      };
    }
    if (u.hp01 < 1 || sh01 > 0.01) {
      const bw = Math.max(14, sprW * 0.9);
      const bx = feet.sx - bw / 2;
      let by = topY - 6;
      const bar = (frac: number, color: string) => { ent.bars.push({ x: bx, y: by, w: bw, frac: Math.max(0, Math.min(1, frac)), color }); by -= 4; };
      bar(u.hp01 / 0.5, "#f87171");
      bar((u.hp01 - 0.5) / 0.5, "#fbbf24");
      if (shMax > 0) bar(sh01 / shMax, "#38bdf8");
    }
    frame.entities.push(ent);
  };
  for (const u of f.units) pushUnit(u);
  for (const tr of f.turrets) {
    const feet = P(cam, tr.x, tr.y, 0);
    if (!feet.visible || feet.depth > POV_MAX_DEPTH + 0.4) continue;
    const key = TURRET_KIND_KEY(tr.kind);
    const img = store.img(key);
    const sprH = POV_UNIT_H.turret * feet.scale * 1.35;
    const sprW = sprH * (img && img.naturalWidth > 0 ? img.naturalWidth / img.naturalHeight : 1);
    const ge = groundEllipse(cam, VIEW_W, VIEW_H, tr.x, tr.y, 0.036);
    const ent: EntityDraw = { depth: feet.depth, shadow: ge ? { sx: ge.sx, sy: ge.sy, rx: ge.rx, ry: ge.ry } : null, sprite: null, glyph: null, dome: null, ring: null, bars: [] };
    if (img) ent.sprite = { key, sx: feet.sx, topY: feet.sy - sprH, w: sprW, h: sprH, flip: false, alpha: 1 };
    else ent.glyph = { sx: feet.sx, sy: feet.sy - sprH / 2, r: sprH * 0.4, color: "#3f3f46" };
    frame.entities.push(ent);
  }
  frame.entities.sort((a, b) => b.depth - a.depth);
  // FX — projected through the same camera (wz 0.012 tracers, as the scene)
  for (const tr of f.tracers) {
    const a = P(cam, tr.x1, tr.y1, 0.012), b = P(cam, tr.x2, tr.y2, 0.012);
    const mid = P(cam, (tr.x1 + tr.x2) / 2, (tr.y1 + tr.y2) / 2, 0.012);
    if (!a.visible || !b.visible) continue;
    frame.tracers.push({
      x1: a.sx, y1: a.sy, x2: b.sx, y2: b.sy, kind: tr.kind, color: tr.color,
      alpha: Math.max(0, Math.min(1, tr.life / tr.maxLife)),
      lwF: mid.visible ? Math.max(0.4, 0.35 / Math.max(0.12, mid.depth)) : 1,
    });
  }
  for (const sh of f.shells) {
    const gx = sh.x1 + (sh.x2 - sh.x1) * sh.t, gy = sh.y1 + (sh.y2 - sh.y1) * sh.t;
    const wz = Math.sin(Math.PI * sh.t) * 0.55 * 0.1;
    const p = P(cam, gx, gy, wz);
    if (!p.visible) continue;
    frame.shells.push({ sx: p.sx, sy: p.sy, r: Math.max(1.6, 0.006 * p.scale), alpha: 0.9 });
  }
  for (const fl of f.flashes) {
    const p = P(cam, fl.x, fl.y, 0.014);
    if (!p.visible) continue;
    const rr = Math.max(2, (fl.big ? 0.012 : 0.006) * p.scale);
    frame.flashes.push({ sx: p.sx, sy: p.sy, r: rr, alpha: 0.95 * Math.max(0, fl.life / fl.maxLife) });
  }
  for (const bl of f.blooms) {
    const p = P(cam, bl.x, bl.y, 0.02);
    if (!p.visible) continue;
    frame.blooms.push({ sx: p.sx, sy: p.sy, r: Math.max(2, 0.014 * p.scale), alpha: 0.8 * Math.max(0, bl.life / bl.maxLife) });
  }
  return frame;
}

// ---------------------------------------------------------------------------
// Background bake — sky + horizon glow + ridges + procedural ground,
// rendered ONCE into an offscreen canvas (the game bakes its ground the
// same way); both renderers blit this identical canvas.
// ---------------------------------------------------------------------------

export function bakeBackground(f: Field): HTMLCanvasElement {
  const cam = f.cam;
  const w = VIEW_W, h = VIEW_H;
  const bg = document.createElement("canvas");
  bg.width = w; bg.height = h;
  const c = bg.getContext("2d")!;
  const hz = horizonY(cam, h);
  const focal = h / 2 / Math.tan(cam.vfov / 2);
  // sky (day — the demo's graded seat)
  const sky = c.createLinearGradient(0, 0, 0, Math.max(1, hz));
  sky.addColorStop(0, "#5f7d95"); sky.addColorStop(0.7, "#9db0ab"); sky.addColorStop(1, "#d8c9a3");
  c.fillStyle = sky; c.fillRect(0, 0, w, Math.max(0, hz + 1));
  const glowOff = Math.max(-w * 0.4, Math.min(w * 1.4, w / 2 + focal * Math.tan(-0.55 - cam.heading)));
  const glow = c.createRadialGradient(glowOff, hz, 0, glowOff, hz, w * 0.55);
  glow.addColorStop(0, "rgba(255,138,60,0.16)"); glow.addColorStop(1, "rgba(255,138,60,0)");
  c.fillStyle = glow; c.fillRect(0, 0, w, Math.max(0, hz + 2));
  const ridge = (seedBase: number, amp: number, col: string, par: number) => {
    c.save(); c.fillStyle = col; c.beginPath(); c.moveTo(-4, hz + 1);
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const fxr = i / steps;
      const idx = Math.floor(fxr * 64 + cam.heading * par * 20);
      const n = mulberry32(seedBase + (((idx % 64) + 64) % 64) * 131)();
      const n2 = mulberry32(seedBase + ((((idx + 1) % 64) + 64) % 64) * 131)();
      c.lineTo(fxr * (w + 8) - 4, hz - 2 - ((n + n2) / 2) * amp);
    }
    c.lineTo(w + 4, hz + 1); c.closePath(); c.fill(); c.restore();
  };
  ridge(777, h * 0.028, "rgba(206,196,168,0.55)", 0.6);
  ridge(424, h * 0.05, "rgba(74,66,52,0.8)", 1.4);
  // ground gradient underpaint
  const gGrad = c.createLinearGradient(0, hz, 0, h);
  gGrad.addColorStop(0, "#8a7a5c"); gGrad.addColorStop(1, "#4c4130");
  c.fillStyle = gGrad; c.fillRect(0, hz, w, h - hz);
  // procedural ground: world-locked speckle through the same projection
  const srnd = mulberry32(f.scene.seed ^ 0x9a17);
  for (let i = 0; i < 5200; i++) {
    const wx = -0.6 + srnd() * (WORLD_W + 1.2);
    const wy = -0.6 + srnd() * (WORLD_H + 1.2);
    const p = projectPoint(cam, w, h, wx, wy, 0);
    if (!p.visible || p.depth > POV_MAX_DEPTH) continue;
    const tone = srnd();
    c.fillStyle = tone < 0.5 ? "rgba(60,50,36,0.25)" : "rgba(214,192,150,0.20)";
    const r = Math.max(0.8, 0.008 * p.scale * (0.5 + srnd()));
    c.beginPath(); c.ellipse(p.sx, p.sy, r, r * 0.45, 0, 0, Math.PI * 2); c.fill();
  }
  // keel weight
  const shGrad = c.createLinearGradient(0, h * 0.72, 0, h);
  shGrad.addColorStop(0, "rgba(0,0,0,0)"); shGrad.addColorStop(1, "rgba(0,0,0,0.30)");
  c.fillStyle = shGrad; c.fillRect(0, h * 0.72, w, h * 0.28);
  // terrain features on the ground plane (the scene's own marks)
  for (let fi = 0; fi < f.scene.terrain.length; fi++) {
    const feat = f.scene.terrain[fi];
    const e = groundEllipse(cam, w, h, feat.x, feat.y, feat.r);
    if (!e) continue;
    const p = projectPoint(cam, w, h, feat.x, feat.y, 0);
    const lw = Math.max(1, 1.8 * (p.scale / 320));
    c.save();
    if (feat.kind === "ridge") {
      c.strokeStyle = "rgba(217,180,120,0.55)"; c.lineWidth = lw; c.setLineDash([7, 5]);
      c.beginPath(); c.ellipse(e.sx, e.sy, e.rx, e.ry, 0, 0, Math.PI * 2); c.stroke();
      c.setLineDash([]); c.globalAlpha = 0.55;
      c.beginPath(); c.ellipse(e.sx, e.sy, e.rx * 0.62, e.ry * 0.62, 0, 0, Math.PI * 2); c.stroke();
    } else if (feat.kind === "rocks") {
      c.fillStyle = "rgba(148,163,184,0.55)";
      const r2 = mulberry32((f.scene.seed ^ (0x51ab + fi * 0x1f3d)) >>> 0);
      for (let d = 0; d < 7; d++) {
        const a = r2() * Math.PI * 2, rr = r2() * 0.8;
        const dr = Math.max(1.2, e.rx * (0.06 + r2() * 0.1));
        c.beginPath(); c.ellipse(e.sx + Math.cos(a) * e.rx * rr, e.sy + Math.sin(a) * e.ry * rr, dr, dr * 0.7, 0, 0, Math.PI * 2); c.fill();
      }
    } else {
      c.strokeStyle = "rgba(113,113,122,0.6)"; c.lineWidth = lw;
      c.beginPath(); c.ellipse(e.sx, e.sy, e.rx, e.ry, 0, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.ellipse(e.sx, e.sy, e.rx * 0.62, e.ry * 0.62, 0, 0, Math.PI * 2); c.stroke();
    }
    c.restore();
  }
  return bg;
}
