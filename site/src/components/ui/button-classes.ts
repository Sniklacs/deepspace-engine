// THE BUTTON LAW (owner 2026-10-16, from live play in the Lab): "anything
// fucking thing clickable has to look like a button." The Lab's Deploy AI
// control and Research Tree entry points rendered as quiet text rows and
// 22px chips — they read as DATA, not doors, and a player could not tell
// what was tappable. These shared class strings are the restyle: they mirror
// ActionButton's visual language (ember primary, filled accents, rounded-xl,
// the Click Law's press dip `active:scale-[0.98] active:brightness-90]`).
// Presentation only — handlers, disabled logic and flow are the
// call sites' own, unchanged.
//
// THE SIZE HALF IS THE COMPACT STANDARD NOW (owner, Nov 12 2026 —
// "I don't know why we have such big buttons. I'm working with a
// small screen and big buttons everywhere."): the 44px floor /
// 48px primary sizes these strings used to carry (min-h-tap /
// min-h-tap-lg + py-3 + text-base on the primaries, ~56px standing)
// are replaced by the standard's classes (styles/app.css § "THE
// COMPACT STANDARD"): .btn-std — 36px at dial 1, 6px × 12px
// padding — and .btn-primary-std — 40px at dial 1, 8px × 16px —
// both priced by the player's HUD dial thereafter. The Button
// Law's other half stands untouched: every one of these still
// LOOKS like a button at a glance.

/** The shared skeleton: shape, weight, and the Click Law press feedback. */
export const BTN_BASE =
  "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all active:scale-[0.98] active:brightness-90";

/** PRIMARY door — the Lab's headline actions (Deploy AI, Begin Study).
 *  The compact primary: 40px at dial 1, filled ember, the strongest
 *  treatment on the page. */
export const BTN_PRIMARY =
  `${BTN_BASE} btn-primary-std text-sm bg-ember text-black shadow-[0_2px_14px_rgba(245,176,77,0.35)] hover:brightness-110 disabled:opacity-40`;

/** PRIMARY door, cyan study variant (the Chipset study card). */
export const BTN_PRIMARY_CYAN =
  `${BTN_BASE} btn-primary-std text-sm bg-cyan-400 text-black shadow-[0_2px_14px_rgba(34,211,238,0.30)] hover:bg-cyan-300 disabled:opacity-40`;

/** The Research Tree's begin action (TechNode's Appoint) — filled purple,
 *  the compact standard, full width of its node card. */
export const BTN_RESEARCH =
  `${BTN_BASE} btn-std w-full text-sm bg-purple-400 text-black hover:bg-purple-300 disabled:opacity-40`;

/** SECONDARY action — a clear but quieter button: bordered, tinted fill,
 *  the compact standard. Accent border/bg/text classes are appended at
 *  the call site (amber Armory, emerald Muster, cyan Satellite/Probe, …). */
export const BTN_SECONDARY =
  `${BTN_BASE} btn-std border text-sm disabled:opacity-40`;

/** The Lab's view-switch doors (Deploy AI / 🌳 Research / 🫂 Leaders) —
 *  the active/inactive fills are appended at the call site. */
export const BTN_TAB =
  `${BTN_BASE} btn-std text-sm`;

/** Modal exits in the Lab's panels (the Exit Law's door, compact size). */
export const BTN_CLOSE =
  `${BTN_BASE} btn-std border border-white/15 text-gray-300 hover:bg-white/10`;
