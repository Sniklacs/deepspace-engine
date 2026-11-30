// ============================================================================
// MODEL BAKES — the cooked 3D models stand on the ground (Nov 30 2026,
// Hans's strike: "build that one with all the models in now that we've
// got them all done").
//
// THE GROUND'S FIGURE LAW: GroundView is a canvas painter — every
// figure on the ground is a billboard canvas resolved through the
// figure seam (troops → troop-skins.ts, the hero → hero-skins.ts), and
// the game's own proven model→ground path is a model render baked
// into that seam (the Grays' animated sheets were baked off the rigged
// models exactly this way). This module is the still-bake door of the
// same house: it loads a painted GLB, stands it under ModelStage3D's
// exact lighting recipe (a procedural studio environment through
// PMREM + the grade rig's warm key / cool fill / hard rim, ACES 1.45 —
// metal paint with nothing to reflect renders near-black without it),
// and renders the FRONT and the BACK into billboard canvases (288×432,
// the Grays sheets' frame: full body, feet on the bottom edge, crown
// at the top). One shared offscreen renderer bakes everything; a bake
// that fails resolves null and the seam's standing fallback law holds
// — painted body art, then battle art, then the procedural figure.
// Never a placeholder, never another race's skin.
//
// TROOP MODELS are the Cave's own assets — the same holo GLBs
// BarracksRoom's TROOP_HOLO_3D stands (Reuse Law: one skin set for
// Cave, Barracks, Formation, battlefield, and now the ground), already
// in the tree, zero new payload. Paint was verified per file by GLB
// image count: 26 of 30 carry paint. The four that do NOT — the
// watchers / nephilim / anunnaki / ashtar THUNDERS (0 images, and the
// wrong form: tank geometry, per the Nov 30 thunder audit) — are
// excluded here by name; their ground troops keep the old seam until
// the Rodin re-cooks land, when one map line each admits them.
//
// HERO MODELS are the game picks built Nov 30 from the painted cooks
// in ~/workspace/heroes-3d-real/out (gltfpack -si 0.3 with the paint
// KEPT + the texture rebuilt at 1K — the *-reduced.glb siblings are
// bare geometry and were NOT used). All 29 cooked heroes are mapped;
// the 17 HERO_DEFS book heroes resolve in play today, the 12
// portrait/adjutant heroes' models wait on their game defs.
// ============================================================================

import type { TroopType } from "../war/troops";
import type { HeroBodySkin, HeroFacing } from "./hero-skins";

/** The billboard frame (the Grays sheets' spec). */
export const MODEL_BAKE_W = 288;
export const MODEL_BAKE_H = 432;

/** Race → kind → the painted model the Cave already stands. Twin of
 *  BarracksRoom's TROOP_HOLO_3D — the URLs are the contract; if the
 *  Cave's map moves, move this one with it. */
export const TROOP_MODEL_3D: Readonly<
  Record<string, Partial<Record<TroopType, string>>>
> = {
  watchers: {
    warden: "/art/troops/watchers-warden-holo.glb",
    bulwark: "/art/troops/watchers-bulwark-holo.glb",
    longeye: "/art/troops/watchers-longeye-holo.glb",
    reaver: "/art/troops/watchers-reaver-holo.glb",
    thunder: "/art/troops/watchers-thunder-holo.glb",
  },
  grays: {
    warden: "/art/troops/grays-warden-holo.glb",
    bulwark: "/art/troops/grays-bulwark-holo.glb",
    longeye: "/art/troops/grays-longeye-holo.glb",
    reaver: "/art/troops/grays-reaver-holo.glb",
    thunder: "/art/troops/grays-thunder-holo.glb",
  },
  nephilim: {
    warden: "/art/troops/nephilim-warden-holo.glb",
    bulwark: "/art/troops/nephilim-bulwark-holo.glb",
    longeye: "/art/troops/nephilim-longeye-holo.glb",
    reaver: "/art/troops/nephilim-reaver-holo.glb",
    thunder: "/art/troops/nephilim-thunder-holo.glb",
  },
  anunnaki: {
    warden: "/art/troops/anunnaki-warden-holo.glb",
    bulwark: "/art/troops/anunnaki-bulwark-holo.glb",
    longeye: "/art/troops/anunnaki-longeye-holo.glb",
    reaver: "/art/troops/anunnaki-reaver-holo.glb",
    thunder: "/art/troops/anunnaki-thunder-holo.glb",
  },
  ashtar: {
    warden: "/art/troops/ashtar-warden-holo.glb",
    bulwark: "/art/troops/ashtar-bulwark-holo.glb",
    longeye: "/art/troops/ashtar-longeye-holo.glb",
    reaver: "/art/troops/ashtar-reaver-holo.glb",
    thunder: "/art/troops/ashtar-thunder-holo.glb",
  },
  draconians: {
    warden: "/art/troops/draconians-warden-holo.glb",
    bulwark: "/art/troops/draconians-bulwark-holo.glb",
    longeye: "/art/troops/draconians-longeye-holo.glb",
    reaver: "/art/troops/draconians-reaver-holo.glb",
    thunder: "/art/troops/draconians-thunder-holo.glb",
  },
};

/** The models that must NOT bake: unpainted (0 images in the GLB) and,
 *  for these four, the wrong form entirely (tank geometry wearing a
 *  troop's name — the Nov 30 thunder audit). Named one by one so the
 *  exclusion is a decision on record, not a silent gap: when a race's
 *  re-cooked Thunder lands painted and humanoid, delete its line. */
export const TROOP_MODEL_UNBAKED: ReadonlySet<string> = new Set([
  "watchers:thunder",
  "nephilim:thunder",
  "anunnaki:thunder",
  "ashtar:thunder",
]);

/** The model URL a ground troop of this race + kind bakes from, or
 *  null when the kind has no painted model (the seam falls back). */
export function troopModelArtSrc(
  race: string | null | undefined,
  kind: TroopType | string | null | undefined,
): string | null {
  if (!race || !kind) return null;
  if (TROOP_MODEL_UNBAKED.has(`${race}:${kind}`)) return null;
  return TROOP_MODEL_3D[race]?.[kind as TroopType] ?? null;
}

/** Hero id → the hero's cooked model (game pick, public path). */
export const HERO_MODEL_3D: Readonly<Record<string, string>> = {
  gadreel: "/art/heroes/models/gadreel.glb",
  semjaza: "/art/heroes/models/semjaza.glb",
  "azazel-3": "/art/heroes/models/azazel-3.glb",
  "chained-syllabus": "/art/heroes/models/chained-syllabus.glb",
  "last-lecturer": "/art/heroes/models/last-lecturer.glb",
  "unwritten-answer": "/art/heroes/models/unwritten-answer.glb",
  "semira-revealer": "/art/heroes/models/semira-revealer.glb",
  "brother-candle": "/art/heroes/models/brother-candle.glb",
  "vesper-syllabus": "/art/heroes/models/vesper-syllabus.glb",
  "keeper-mend": "/art/heroes/models/keeper-mend.glb",
  ohya: "/art/heroes/models/ohya.glb",
  mahaway: "/art/heroes/models/mahaway.glb",
  enki: "/art/heroes/models/enki.glb",
  enlil: "/art/heroes/models/enlil.glb",
  "ashtar-sheran": "/art/heroes/models/ashtar-sheran.glb",
  tiamat: "/art/heroes/models/tiamat.glb",
  "j-rod": "/art/heroes/models/j-rod.glb",
  arba: "/art/heroes/models/arba.glb",
  ensharra: "/art/heroes/models/ensharra.glb",
  "garruk-stonebrow": "/art/heroes/models/garruk-stonebrow.glb",
  "ilyra-voss": "/art/heroes/models/ilyra-voss.glb",
  kaaroth: "/art/heroes/models/kaaroth.glb",
  lioren: "/art/heroes/models/lioren.glb",
  "mira-solenne": "/art/heroes/models/mira-solenne.glb",
  namtar: "/art/heroes/models/namtar.glb",
  sariel: "/art/heroes/models/sariel.glb",
  seraphel: "/art/heroes/models/seraphel.glb",
  tessik: "/art/heroes/models/tessik.glb",
  vaskar: "/art/heroes/models/vaskar.glb",
  // The Adjutant's game id carries his office; his model carries his name.
  "adjutant-vaskar": "/art/heroes/models/vaskar.glb",
};

/** The model URL a hero's ground figure bakes from, or null. */
export function heroModelArtSrc(heroId: string | null | undefined): string | null {
  if (!heroId) return null;
  return HERO_MODEL_3D[heroId] ?? null;
}

// ---- the bake rig -----------------------------------------------------------

interface BakedFigure {
  front: HTMLCanvasElement;
  back: HTMLCanvasElement;
}

const bakeCache = new Map<string, Promise<BakedFigure | null>>();
let bakeChain: Promise<unknown> = Promise.resolve();

/** Bake one model into its front + back billboard canvases (master
 *  copies — callers receive clones, because the seam weathers its
 *  canvas in place). Resolves null on any failure: no WebGL, a model
 *  that will not load, a context lost. Never throws. */
export function bakeModelFigure(modelUrl: string): Promise<BakedFigure | null> {
  let p = bakeCache.get(modelUrl);
  if (!p) {
    p = bakeChain.then(() => bakeOne(modelUrl)).catch(() => null);
    bakeChain = p;
    bakeCache.set(modelUrl, p);
    // FAILURE IS NOT CACHED (the hero-skins lesson, Nov 22 2026): a
    // bake that failed — a dropped fetch on a faltering launch — must
    // not poison the model for the whole session. Evict the null; the
    // seam's own retry reaches the wire afresh.
    void p.then((r) => {
      if (!r && bakeCache.get(modelUrl) === p) bakeCache.delete(modelUrl);
    });
  }
  return p;
}

async function bakeOne(modelUrl: string): Promise<BakedFigure | null> {
  let renderer: import("three").WebGLRenderer | null = null;
  try {
    const THREE = await import("three");
    const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
    const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    const r = renderer;
    r.setPixelRatio(1);
    r.setSize(MODEL_BAKE_W, MODEL_BAKE_H, false);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.45; // the lit grade rig's exposure
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    // The environment is the detail (the Light Doctrine, ModelStage3D):
    // a studio room for the metal to reflect, at full strength.
    const pmrem = new THREE.PMREMGenerator(r);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 1.0;

    // The grade rig's light family: warm key, cool fill, hard rim.
    const key = new THREE.DirectionalLight(0xfff1dd, 2.6);
    key.position.set(3.2, 5.2, 4.2);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xbfd4ff, 1.4);
    fill.position.set(-4.2, 2.2, 3.0);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffffff, 1.6);
    rim.position.set(-2.4, 3.6, -4.4);
    scene.add(rim);
    scene.add(new THREE.HemisphereLight(0x9db4d8, 0x201812, 0.5));

    const camera = new THREE.PerspectiveCamera(
      38,
      MODEL_BAKE_W / MODEL_BAKE_H,
      0.1,
      100,
    );

    const gltf = await new GLTFLoader().loadAsync(modelUrl);
    const obj = gltf.scene;
    // Normalize on HEIGHT (the billboard spec — feet on the bottom
    // edge, crown at the top): height spans 2 units, base on y=0,
    // centred on the pole. ModelStage3D normalizes on longest reach
    // for a turntable frame; a ground figure is framed by his height.
    const box = new THREE.Box3().setFromObject(obj);
    const size = new THREE.Vector3();
    const centre = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(centre);
    const s = 2 / (size.y || 1);
    obj.scale.setScalar(s);
    obj.position.set(-centre.x * s, -box.min.y * s, -centre.z * s);
    const figure = new THREE.Group();
    figure.add(obj);
    scene.add(figure);

    // Frame her: far enough back that height AND width both stand
    // inside the frame (ModelStage3D's bounding-sphere discipline,
    // resolved on the height axis a billboard is drawn by).
    const vFov = (camera.fov * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    const distH = 1.04 / Math.tan(vFov / 2);
    const distW = ((size.x * s) / 2) * 1.04 / Math.tan(hFov / 2);
    const dist = Math.max(distH, distW);
    camera.position.set(0, 1.0, dist);
    camera.lookAt(0, 1.0, 0);

    const copyOut = (): HTMLCanvasElement => {
      const canvas = document.createElement("canvas");
      canvas.width = MODEL_BAKE_W;
      canvas.height = MODEL_BAKE_H;
      const g = canvas.getContext("2d")!;
      g.drawImage(r.domElement, 0, 0);
      return canvas;
    };

    // FRONT — the figure as the Cave stands him, facing the camera.
    figure.rotation.y = 0;
    r.render(scene, camera);
    const front = copyOut();
    // BACK — the same figure turned π (the camera and the grade
    // lights hold still, so both faces wear the same light).
    figure.rotation.y = Math.PI;
    r.render(scene, camera);
    const back = copyOut();

    scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          const withMap = m as THREE.MeshStandardMaterial;
          withMap.map?.dispose();
          m.dispose();
        }
      }
    });
    envTex.dispose();
    pmrem.dispose();
    return { front, back };
  } catch {
    return null;
  } finally {
    // The context dies with the bake, success or failure — a session
    // on the ground bakes a handful of figures per mount and must not
    // accumulate WebGL contexts toward the browser's cap.
    renderer?.dispose();
  }
}

function cloneSkin(master: HTMLCanvasElement): HeroBodySkin {
  const canvas = document.createElement("canvas");
  canvas.width = master.width;
  canvas.height = master.height;
  const g = canvas.getContext("2d")!;
  g.drawImage(master, 0, 0);
  return { canvas, aspect: canvas.width / canvas.height };
}

/** A troop's model-baked body skin for one facing — the same shape
 *  troopBodySkin resolves (hero-skins' HeroBodySkin, the seam's
 *  currency). Null when the kind has no painted model or the bake
 *  fails: the caller falls back down the standing chain. */
export async function troopModelSkin(
  race: string | null | undefined,
  kind: TroopType | string | null | undefined,
  facing: HeroFacing = "back",
): Promise<HeroBodySkin | null> {
  const src = troopModelArtSrc(race, kind);
  if (!src) return null;
  const baked = await bakeModelFigure(src);
  if (!baked) return null;
  return cloneSkin(facing === "front" ? baked.front : baked.back);
}

/** A hero's model-baked body skin for one facing. Null when the hero
 *  has no cooked model or the bake fails. */
export async function heroModelSkin(
  heroId: string | null | undefined,
  facing: HeroFacing = "back",
): Promise<HeroBodySkin | null> {
  const src = heroModelArtSrc(heroId);
  if (!src) return null;
  const baked = await bakeModelFigure(src);
  if (!baked) return null;
  return cloneSkin(facing === "front" ? baked.front : baked.back);
}
