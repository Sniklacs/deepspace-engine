// ============================================================================
// TROOP BODY SKINS — the painted full-body art a ground troop WEARS on
// the beachhead (ground skins v2, Oct 31 2026; Hans's walk verdict the
// same night: the ground troops showed him no improved skins at all).
//
// THE GAP THIS CLOSES: before this registry, every player figure on the
// ground — every party member, every staged troop — resolved to ONE
// procedural canvas (GroundView's figureSkinCanvas): the same cloaked
// figure repeated, no kind, no race, no facing. The Chorus (the enemy)
// had per-kind canvases; the player's own troops had nothing. Now a
// troop resolves through the same door the heroes use (hero-skins.ts):
// race + kind + facing → painted body art (full body, alpha cut, feet
// on the bottom edge, crown at the top — the billboard spec).
//
// A SKIN IS FRONT AND BACK (owner law, Oct 25 2026) — the seam picks by
// facing exactly as the hero seam does: facing the camera wears the
// front; facing away, the back. A race/kind with no entry resolves
// null and the figure keeps the procedural canvas — never a wrong
// race's skin, never a back worn to someone's face.
//
// SHIPPED: draconians, all five kinds (bulwark / reaver / longeye /
// thunder / warden), painted in the race's soul — black basalt plate,
// ember lava-crack seams, horned helms, wings and tails — kind kit
// readable at gameplay distance (the bulwark's tower shield, the
// longeye's long rifle, the warden's dome-emitter rig, the thunder's
// twin siege cannons). Other races arrive as art-only additions here.
// ============================================================================

import type { TroopType } from "../war/troops";
import type { HeroBodySkin, HeroFacing } from "./hero-skins";

export type { HeroFacing as TroopFacing } from "./hero-skins";

/** One troop kind's body art: both views of the same kit. `front` is
 *  typed optional only so a registration can be written down before
 *  its front is painted — the registry tests pin that every SHIPPED
 *  entry carries both (the front law); the seam treats a missing
 *  front as no art for that facing. */
export interface TroopBodyArt {
  back: string;
  front?: string;
}

/** Race id → kind → body art. The race ids are the world's raceLock
 *  values (draconians / watchers / grays / ashtar / anunnaki /
 *  nephilim), the same ids the unit-sprite library uses. */
export const TROOP_BODY_ART: Readonly<
  Record<string, Partial<Record<TroopType, TroopBodyArt>>>
> = {
  draconians: {
    bulwark: {
      back: "/art/troops/bodies/draconians/bulwark-back.webp",
      front: "/art/troops/bodies/draconians/bulwark-front.webp",
    },
    reaver: {
      back: "/art/troops/bodies/draconians/reaver-back.webp",
      front: "/art/troops/bodies/draconians/reaver-front.webp",
    },
    longeye: {
      back: "/art/troops/bodies/draconians/longeye-back.webp",
      front: "/art/troops/bodies/draconians/longeye-front.webp",
    },
    thunder: {
      back: "/art/troops/bodies/draconians/thunder-back.webp",
      front: "/art/troops/bodies/draconians/thunder-front.webp",
    },
    warden: {
      back: "/art/troops/bodies/draconians/warden-back.webp",
      front: "/art/troops/bodies/draconians/warden-front.webp",
    },
  },
};

/** The body art path for a troop's race + kind + facing, or null when
 *  no art exists for that combination (the common case for unshipped
 *  races — the procedural figure is the default skin). Defaults to
 *  the back, the view the ground game has always worn. */
export function troopBodyArtSrc(
  race: string | null | undefined,
  kind: TroopType | string | null | undefined,
  facing: HeroFacing = "back",
): string | null {
  if (!race || !kind) return null;
  const art = TROOP_BODY_ART[race]?.[kind as TroopType];
  if (!art) return null;
  return facing === "front" ? (art.front ?? null) : art.back;
}

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  let p = imageCache.get(src);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
    imageCache.set(src, p);
  }
  return p;
}

/** The race's painted BATTLE unit art for a kind + facing — the
 *  fallback skin (Nov 29 2026, Hans's live report: "the skins still
 *  aren't there on the ground"). The bodies registry above carries
 *  only the Draconians' portrait body paintings; every other race's
 *  troops fell through to the procedural figure even though her
 *  painted battle art — front and back, all five kinds — already
 *  stands in the game at /art/battle/units/<race>/<kind>-<facing>.webp
 *  (the same chain BeachheadView falls back to). Race-keyed, so it
 *  is never a wrong race's skin; a kind the battle set does not
 *  carry simply fails to load and resolves null below. INTERIM: the
 *  battle cuts are square-format — the true portrait body paintings
 *  for the five races remain owed art, and when they land in the
 *  bodies registry they take precedence over this fallback. */
export function troopBattleArtSrc(
  race: string | null | undefined,
  kind: TroopType | string | null | undefined,
  facing: HeroFacing = "back",
): string | null {
  if (!race || !kind) return null;
  return `/art/battle/units/${race}/${kind}-${facing}.webp`;
}

/** Load a troop's painted body skin for one facing as a fresh canvas
 *  (the caller may weather it in place — texturizeFigure — without
 *  touching the cache). The bodies registry stands first; where a
 *  race has no body painting yet, her own battle painting stands in
 *  (troopBattleArtSrc). Resolves null when no art exists for that
 *  race/kind/facing or the art fails to load: the caller falls back
 *  to the procedural figure. Never throws. */
export async function troopBodySkin(
  race: string | null | undefined,
  kind: TroopType | string | null | undefined,
  facing: HeroFacing = "back",
): Promise<HeroBodySkin | null> {
  const src = troopBodyArtSrc(race, kind, facing) ?? troopBattleArtSrc(race, kind, facing);
  if (!src) return null;
  const img = await loadImage(src);
  if (!img || !img.naturalWidth || !img.naturalHeight) return null;
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const g = canvas.getContext("2d");
  if (!g) return null;
  g.drawImage(img, 0, 0);
  return { canvas, aspect: canvas.width / canvas.height };
}

// ============================================================================
// ANIMATED TROOP SHEETS — the rigged troops MOVE on the ground (Nov 29
// 2026, Hans: "move those into the game... wired to what they're
// doing"). Each rigged troop's five Mixamo clips (idle / walk / run /
// attack / death) were baked off the real FBX in a headless render —
// 10 fps (the breathing idle at 5), transparent background, one fixed
// framing per troop: full body, feet on the frame's bottom edge, crown
// at the top, the billboard spec the stills obey. One sprite sheet per
// kind × clip × facing lives at /art/troops/anim/<race>/; the ground
// draws ONE frame rect out of the sheet canvas (FigureSkin.srcRect),
// exactly the extractor's clock-picked animation carried to troops.
//
// The clip a member wears is chosen by pickTroopAnimClip from what he
// is DOING (firing beats moving; run past the run threshold; else
// walk; else idle) — death is state-driven at the seam (a member who
// falls plays his death sheet once where he fell). A race/kind with
// no entry here resolves null and the member keeps the still seam
// above — never a placeholder, never another race's motion.
// ============================================================================

export type TroopAnimClip = "idle" | "walk" | "run" | "attack" | "death";

export const TROOP_ANIM_CLIPS: readonly TroopAnimClip[] = [
  "idle",
  "walk",
  "run",
  "attack",
  "death",
];

/** One baked sheet's layout, as authored in the sheet file: frames of
 *  frameW × frameH px in a cols × rows grid, played at fps. */
export interface TroopAnimSheetDef {
  src: string;
  frames: number;
  cols: number;
  rows: number;
  fps: number;
  frameW: number;
  frameH: number;
}

/** Race id → kind → facing → clip → sheet. Grays ship first — all
 *  five kinds, both facings, all five clips (the registry tests pin
 *  the completeness, and that every sheet file exists). */
export const TROOP_ANIM_ART: Readonly<
  Record<
    string,
    Partial<
      Record<TroopType, Record<HeroFacing, Partial<Record<TroopAnimClip, TroopAnimSheetDef>>>>
    >
  >
> = {
  grays: {
    // GENERATED from the bake manifest — see
    // ~/workspace/grays-ground-anim (bake.html) for provenance.
    warden: {
      front: {
        idle: { src: "/art/troops/anim/grays/warden-idle-front.webp", frames: 50, cols: 8, rows: 7, fps: 5, frameW: 288, frameH: 432 },
        walk: { src: "/art/troops/anim/grays/warden-walk-front.webp", frames: 10, cols: 8, rows: 2, fps: 10, frameW: 288, frameH: 432 },
        run: { src: "/art/troops/anim/grays/warden-run-front.webp", frames: 6, cols: 8, rows: 1, fps: 10, frameW: 288, frameH: 432 },
        attack: { src: "/art/troops/anim/grays/warden-attack-front.webp", frames: 17, cols: 8, rows: 3, fps: 10, frameW: 288, frameH: 432 },
        death: { src: "/art/troops/anim/grays/warden-death-front.webp", frames: 39, cols: 8, rows: 5, fps: 10, frameW: 288, frameH: 432 },
      },
      back: {
        idle: { src: "/art/troops/anim/grays/warden-idle-back.webp", frames: 50, cols: 8, rows: 7, fps: 5, frameW: 288, frameH: 432 },
        walk: { src: "/art/troops/anim/grays/warden-walk-back.webp", frames: 10, cols: 8, rows: 2, fps: 10, frameW: 288, frameH: 432 },
        run: { src: "/art/troops/anim/grays/warden-run-back.webp", frames: 6, cols: 8, rows: 1, fps: 10, frameW: 288, frameH: 432 },
        attack: { src: "/art/troops/anim/grays/warden-attack-back.webp", frames: 17, cols: 8, rows: 3, fps: 10, frameW: 288, frameH: 432 },
        death: { src: "/art/troops/anim/grays/warden-death-back.webp", frames: 39, cols: 8, rows: 5, fps: 10, frameW: 288, frameH: 432 },
      },
    },
    bulwark: {
      front: {
        idle: { src: "/art/troops/anim/grays/bulwark-idle-front.webp", frames: 50, cols: 8, rows: 7, fps: 5, frameW: 288, frameH: 432 },
        walk: { src: "/art/troops/anim/grays/bulwark-walk-front.webp", frames: 10, cols: 8, rows: 2, fps: 10, frameW: 288, frameH: 432 },
        run: { src: "/art/troops/anim/grays/bulwark-run-front.webp", frames: 6, cols: 8, rows: 1, fps: 10, frameW: 288, frameH: 432 },
        attack: { src: "/art/troops/anim/grays/bulwark-attack-front.webp", frames: 17, cols: 8, rows: 3, fps: 10, frameW: 288, frameH: 432 },
        death: { src: "/art/troops/anim/grays/bulwark-death-front.webp", frames: 39, cols: 8, rows: 5, fps: 10, frameW: 288, frameH: 432 },
      },
      back: {
        idle: { src: "/art/troops/anim/grays/bulwark-idle-back.webp", frames: 50, cols: 8, rows: 7, fps: 5, frameW: 288, frameH: 432 },
        walk: { src: "/art/troops/anim/grays/bulwark-walk-back.webp", frames: 10, cols: 8, rows: 2, fps: 10, frameW: 288, frameH: 432 },
        run: { src: "/art/troops/anim/grays/bulwark-run-back.webp", frames: 6, cols: 8, rows: 1, fps: 10, frameW: 288, frameH: 432 },
        attack: { src: "/art/troops/anim/grays/bulwark-attack-back.webp", frames: 17, cols: 8, rows: 3, fps: 10, frameW: 288, frameH: 432 },
        death: { src: "/art/troops/anim/grays/bulwark-death-back.webp", frames: 39, cols: 8, rows: 5, fps: 10, frameW: 288, frameH: 432 },
      },
    },
    longeye: {
      front: {
        idle: { src: "/art/troops/anim/grays/longeye-idle-front.webp", frames: 50, cols: 8, rows: 7, fps: 5, frameW: 288, frameH: 432 },
        walk: { src: "/art/troops/anim/grays/longeye-walk-front.webp", frames: 10, cols: 8, rows: 2, fps: 10, frameW: 288, frameH: 432 },
        run: { src: "/art/troops/anim/grays/longeye-run-front.webp", frames: 6, cols: 8, rows: 1, fps: 10, frameW: 288, frameH: 432 },
        attack: { src: "/art/troops/anim/grays/longeye-attack-front.webp", frames: 3, cols: 8, rows: 1, fps: 10, frameW: 288, frameH: 432 },
        death: { src: "/art/troops/anim/grays/longeye-death-front.webp", frames: 38, cols: 8, rows: 5, fps: 10, frameW: 288, frameH: 432 },
      },
      back: {
        idle: { src: "/art/troops/anim/grays/longeye-idle-back.webp", frames: 50, cols: 8, rows: 7, fps: 5, frameW: 288, frameH: 432 },
        walk: { src: "/art/troops/anim/grays/longeye-walk-back.webp", frames: 10, cols: 8, rows: 2, fps: 10, frameW: 288, frameH: 432 },
        run: { src: "/art/troops/anim/grays/longeye-run-back.webp", frames: 6, cols: 8, rows: 1, fps: 10, frameW: 288, frameH: 432 },
        attack: { src: "/art/troops/anim/grays/longeye-attack-back.webp", frames: 3, cols: 8, rows: 1, fps: 10, frameW: 288, frameH: 432 },
        death: { src: "/art/troops/anim/grays/longeye-death-back.webp", frames: 38, cols: 8, rows: 5, fps: 10, frameW: 288, frameH: 432 },
      },
    },
    reaver: {
      front: {
        idle: { src: "/art/troops/anim/grays/reaver-idle-front.webp", frames: 50, cols: 8, rows: 7, fps: 5, frameW: 288, frameH: 432 },
        walk: { src: "/art/troops/anim/grays/reaver-walk-front.webp", frames: 10, cols: 8, rows: 2, fps: 10, frameW: 288, frameH: 432 },
        run: { src: "/art/troops/anim/grays/reaver-run-front.webp", frames: 6, cols: 8, rows: 1, fps: 10, frameW: 288, frameH: 432 },
        attack: { src: "/art/troops/anim/grays/reaver-attack-front.webp", frames: 3, cols: 8, rows: 1, fps: 10, frameW: 288, frameH: 432 },
        death: { src: "/art/troops/anim/grays/reaver-death-front.webp", frames: 38, cols: 8, rows: 5, fps: 10, frameW: 288, frameH: 432 },
      },
      back: {
        idle: { src: "/art/troops/anim/grays/reaver-idle-back.webp", frames: 50, cols: 8, rows: 7, fps: 5, frameW: 288, frameH: 432 },
        walk: { src: "/art/troops/anim/grays/reaver-walk-back.webp", frames: 10, cols: 8, rows: 2, fps: 10, frameW: 288, frameH: 432 },
        run: { src: "/art/troops/anim/grays/reaver-run-back.webp", frames: 6, cols: 8, rows: 1, fps: 10, frameW: 288, frameH: 432 },
        attack: { src: "/art/troops/anim/grays/reaver-attack-back.webp", frames: 3, cols: 8, rows: 1, fps: 10, frameW: 288, frameH: 432 },
        death: { src: "/art/troops/anim/grays/reaver-death-back.webp", frames: 38, cols: 8, rows: 5, fps: 10, frameW: 288, frameH: 432 },
      },
    },
    thunder: {
      front: {
        idle: { src: "/art/troops/anim/grays/thunder-idle-front.webp", frames: 42, cols: 8, rows: 6, fps: 5, frameW: 288, frameH: 432 },
        walk: { src: "/art/troops/anim/grays/thunder-walk-front.webp", frames: 12, cols: 8, rows: 2, fps: 10, frameW: 288, frameH: 432 },
        run: { src: "/art/troops/anim/grays/thunder-run-front.webp", frames: 7, cols: 8, rows: 1, fps: 10, frameW: 288, frameH: 432 },
        attack: { src: "/art/troops/anim/grays/thunder-attack-front.webp", frames: 3, cols: 8, rows: 1, fps: 10, frameW: 288, frameH: 432 },
        death: { src: "/art/troops/anim/grays/thunder-death-front.webp", frames: 26, cols: 8, rows: 4, fps: 10, frameW: 288, frameH: 432 },
      },
      back: {
        idle: { src: "/art/troops/anim/grays/thunder-idle-back.webp", frames: 42, cols: 8, rows: 6, fps: 5, frameW: 288, frameH: 432 },
        walk: { src: "/art/troops/anim/grays/thunder-walk-back.webp", frames: 12, cols: 8, rows: 2, fps: 10, frameW: 288, frameH: 432 },
        run: { src: "/art/troops/anim/grays/thunder-run-back.webp", frames: 7, cols: 8, rows: 1, fps: 10, frameW: 288, frameH: 432 },
        attack: { src: "/art/troops/anim/grays/thunder-attack-back.webp", frames: 3, cols: 8, rows: 1, fps: 10, frameW: 288, frameH: 432 },
        death: { src: "/art/troops/anim/grays/thunder-death-back.webp", frames: 26, cols: 8, rows: 4, fps: 10, frameW: 288, frameH: 432 },
      },
    },  },
};

/** The sheet def for a race + kind + facing + clip, or null when the
 *  troop has no baked motion for it (the common case for unshipped
 *  races — the still seam stands). */
export function troopAnimSheetDef(
  race: string | null | undefined,
  kind: TroopType | string | null | undefined,
  facing: HeroFacing,
  clip: TroopAnimClip,
): TroopAnimSheetDef | null {
  if (!race || !kind) return null;
  return TROOP_ANIM_ART[race]?.[kind as TroopType]?.[facing]?.[clip] ?? null;
}

/** A loaded sheet: the canvas the ground draws frame rects out of,
 *  plus the def resolved into CANVAS pixels (the loader draws sheets
 *  at TROOP_ANIM_LOAD_SCALE, so frame rects must be read off the
 *  loaded def, never the authored one). */
export interface TroopAnimSheet {
  canvas: HTMLCanvasElement;
  def: TroopAnimSheetDef & { frameAspect: number };
}

/** Sheets decode big (a 50-frame idle is 2304×3024 in the file). The
 *  ground draws figures a few hundred px tall at most, so sheets load
 *  at 3/4 scale — a quarter of the decoded memory for no visible loss
 *  at gameplay distance. */
export const TROOP_ANIM_LOAD_SCALE = 0.75;

const animSheetCache = new Map<string, Promise<TroopAnimSheet | null>>();

/** Load a baked sheet as a canvas, cached per src. Resolves null when
 *  the troop has no such sheet or the file fails to load — the caller
 *  falls back to the still seam. Never throws. */
export function troopAnimSheet(
  race: string | null | undefined,
  kind: TroopType | string | null | undefined,
  facing: HeroFacing,
  clip: TroopAnimClip,
): Promise<TroopAnimSheet | null> {
  const def = troopAnimSheetDef(race, kind, facing, clip);
  if (!def) return Promise.resolve(null);
  let p = animSheetCache.get(def.src);
  if (!p) {
    p = (async () => {
      // ANIMPROBE (freeze-hunt, TEMPORARY): second-level loader
      // events, recorded only when GroundView's probe armed the
      // window.__animSheetEvents array (?animprobe=1); inert otherwise.
      const sheetEvent = (stage: string, extra?: Record<string, unknown>): void => {
        try {
          const w = window as unknown as { __animSheetEvents?: unknown[] };
          if (Array.isArray(w.__animSheetEvents) && w.__animSheetEvents.length < 300) {
            w.__animSheetEvents.push({ src: def.src, stage, ...extra });
          }
        } catch { /* probe must never break the loader */ }
      };
      sheetEvent("start");
      const img = await loadImage(def.src);
      if (!img) {
        sheetEvent("img-null");
        return null;
      }
      if (!img.naturalWidth || !img.naturalHeight) {
        sheetEvent("img-zero", { w: img.naturalWidth, h: img.naturalHeight });
        return null;
      }
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.naturalWidth * TROOP_ANIM_LOAD_SCALE);
      canvas.height = Math.round(img.naturalHeight * TROOP_ANIM_LOAD_SCALE);
      const g = canvas.getContext("2d");
      if (!g) {
        sheetEvent("ctx-null");
        return null;
      }
      sheetEvent("ok", { w: img.naturalWidth, h: img.naturalHeight });
      g.drawImage(img, 0, 0, canvas.width, canvas.height);
      const frameW = def.frameW * TROOP_ANIM_LOAD_SCALE;
      const frameH = def.frameH * TROOP_ANIM_LOAD_SCALE;
      return {
        canvas,
        def: { ...def, frameW, frameH, frameAspect: frameW / frameH },
      };
    })();
    animSheetCache.set(def.src, p);
  }
  return p;
}

/** The pixel rect of one frame inside a loaded sheet's canvas. */
export function troopAnimFrameRect(
  def: TroopAnimSheetDef,
  frame: number,
): { x: number; y: number; w: number; h: number } {
  const f = Math.max(0, Math.min(def.frames - 1, Math.floor(frame)));
  return {
    x: (f % def.cols) * def.frameW,
    y: Math.floor(f / def.cols) * def.frameH,
    w: def.frameW,
    h: def.frameH,
  };
}

/** Ground speed (m/s) past which a moving member reads as RUNNING —
 *  under it he walks. PARTY_SPEED is 3.2 m/s (ground-party.ts): a
 *  squad formed up and travelling reads run; a squad shuffling into
 *  position reads walk. */
export const TROOP_ANIM_RUN_MIN_MPS = 2.0;
/** Below this ground speed a member is standing — idle. */
export const TROOP_ANIM_WALK_MIN_MPS = 0.25;

/** THE STATE → CLIP LAW, pure: what a member is doing picks his clip.
 *  Firing beats moving (a man shooting mid-stride wears his attack);
 *  past the run threshold he runs; moving at all he walks; otherwise
 *  he idles. Death is NOT decided here — the seam plays it once, off
 *  the alive→dead transition, where this function's inputs no longer
 *  exist. */
export function pickTroopAnimClip(input: {
  firing: boolean;
  speedMps: number;
}): TroopAnimClip {
  if (input.firing) return "attack";
  if (input.speedMps >= TROOP_ANIM_RUN_MIN_MPS) return "run";
  if (input.speedMps > TROOP_ANIM_WALK_MIN_MPS) return "walk";
  return "idle";
}

/** The frame a sheet shows at an elapsed time: looping clips wrap
 *  (idle / walk / run breathe forever); one-shot clips (attack /
 *  death) play through and hold their last frame. */
export function troopAnimFrameAt(
  def: Pick<TroopAnimSheetDef, "frames" | "fps">,
  elapsedMs: number,
  loop: boolean,
): number {
  const f = Math.floor((Math.max(0, elapsedMs) / 1000) * def.fps);
  if (loop) return f % def.frames;
  return Math.min(f, def.frames - 1);
}
