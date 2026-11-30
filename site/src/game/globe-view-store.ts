// GLOBE VIEW STORE — the World globe's view state, held OUTSIDE the
// component (owner 2026-10-24, the Origin Law: "everything should
// remember where it came from and what it came for").
//
// The Origin Law's return leg is only honest if the origin is as it
// was left. The globe's camera pose, its selected site, its legend and
// the selected planet's sheet used to live inside WorldGlobe /
// WorldMapView, which UNMOUNT on every tab switch — so a player who
// rode the globe into a site's Exploration Hall and came back found a
// reset globe: default spin, nothing selected, sheet closed. A return
// that resets the origin is as bad as no return (owner 02:52: "I don't
// want to snap back and lose my place").
//
// So the pose and the selections live here, in a plain module-level
// store the components borrow on mount: the camera object is shared
// by identity (the frame loop mutates it in place, so every mutation
// is already the store's), and the selections are initialised from the
// store and written through on change. The legend's LAYER toggles,
// the grid and the filters already persist in localStorage inside
// WorldGlobe and are deliberately not duplicated here.
//
// Session-scoped only: a full reload starts the globe at the same
// default pose it has always started at. Nothing here is saved to the
// server or to disk.

/** The globe camera's pose — the exact shape of WorldGlobe's ViewState. */
export interface GlobeViewPose {
  spin: number;
  tilt: number;
  scale: number;
  targetScale: number;
}

/** The pose a first-ever mount has always opened at. */
export const GLOBE_DEFAULT_POSE: GlobeViewPose = {
  spin: 24,
  tilt: 14,
  scale: 1,
  targetScale: 1,
};

export const globeViewStore = {
  /** The camera pose, shared by identity with the mounted globe. */
  view: { ...GLOBE_DEFAULT_POSE } as GlobeViewPose,
  /** The globe's selected marker/site id — its sheet rides on this. */
  selectedId: null as string | null,
  /** Whether the legend panel stands open (its layer toggles persist
   *  separately, in localStorage, as they always have). */
  legendOpen: true,
  /** The selected planet on the World stage — PlanetSheet rides on it. */
  selectedPlanetId: null as string | null,
  /**
   * The last tap-to-fly focus nonce the globe has consumed. play.tsx
   * and WorldMapView keep an already-flown target alive across the
   * World's unmount/remount (a chat coordinate chip's landing); without
   * this record the remounted globe would re-fly that old flight and
   * throw away the restored pose. A genuinely new focus always
   * carries a fresh nonce and still flies.
   */
  focusNonce: 0,
};
