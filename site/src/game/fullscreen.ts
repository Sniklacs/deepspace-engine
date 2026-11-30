// fullscreen.ts — FULLSCREEN, ALWAYS (owner, Oct 19 2026 law;
// Nov 6 2026 device grade: "It's supposed to be full screen all the
// time anyway" — said over a screenshot with the browser's bar
// standing across the top of his battle).
//
// The one careful ask, shared by every caller:
//   · ask on the DOCUMENT ELEMENT (the whole game, not a panel);
//   · the navigationUI:"hide" form is tried FIRST, and if the
//     browser refuses it — by rejection OR by throwing synchronously
//     (the play-route arm's hole: a sync throw used to be swallowed
//     by its try/catch and the plain fallback never ran) — the plain
//     form is asked;
//   · a player who deliberately left fullscreen through the game's
//     own toggle is respected (noteFullscreenUserOff): the game
//     never fights its player for the screen back.
//
// Asking is best-effort by design: browsers gate the API behind a
// user gesture, so callers ask from inside taps (entering the ground
// IS a tap; the ground re-asks on its first touch) and stay silent
// when refused — the next tap asks again.
let userOff = false;

export function noteFullscreenUserOff(off: boolean): void {
  userOff = off;
}

export function fullscreenUserOff(): boolean {
  return userOff;
}

export function isFullscreen(): boolean {
  return typeof document !== "undefined" && !!document.fullscreenElement;
}

export function requestGameFullscreen(): void {
  if (userOff) return;
  try {
    if (typeof document === "undefined") return;
    const el = document.documentElement as HTMLElement & {
      requestFullscreen?: (opts?: { navigationUI?: string }) => Promise<void> | void;
    };
    if (!el.requestFullscreen || document.fullscreenElement) return;
    try {
      const p = el.requestFullscreen({ navigationUI: "hide" });
      if (p && typeof (p as Promise<void>).catch === "function") {
        void (p as Promise<void>).catch(() => {
          try {
            void el.requestFullscreen?.();
          } catch {
            /* best effort — the next tap asks again */
          }
        });
      }
    } catch {
      // The options form threw synchronously (some browsers reject
      // the argument itself): ask plainly, in the same gesture.
      try {
        void el.requestFullscreen();
      } catch {
        /* best effort */
      }
    }
  } catch {
    /* some browsers have no element fullscreen at all */
  }
}

export function exitGameFullscreen(): void {
  try {
    if (typeof document !== "undefined" && document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
  } catch {
    /* best effort */
  }
}
