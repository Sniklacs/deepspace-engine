// notifications.ts — THE NOTIFICATION ASK + the display layer (owner
// 2026-10-24: "I need notifications permissions — and I haven't seen
// any yet"). Nothing in the game called Notification.requestPermission:
// the permission could never be granted because it was never requested.
//
// WHAT THIS MODULE IS:
//   • the STATE — the browser's true answer (granted / denied / not
//     asked / unsupported), read live, never cached into a lie;
//   • the ASK — Notification.requestPermission(), fired only from a
//     player's own tap (the Settings door, or the one contextual ask);
//   • the DISPLAY — showGameNotification(), via the service worker's
//     showNotification where a registration exists (the same door real
//     Web Push will walk through later), falling back to a page
//     Notification. The completion-dings work calls this; nothing here
//     invents events of its own beyond the opt-in confirmation.
//
// WHAT THIS MODULE IS NOT: Web Push. There is no push subscription, no
// VAPID keypair, and no server sender — a notification can only be
// shown while the game is alive on the device (open tab or installed
// app in the background). True push — the game closed and still called
// — needs server keys + a subscription endpoint + a 'push' handler in
// public/sw.js. Stated plainly so nobody mistakes this layer for it.
//
// THE CONTEXTUAL ASK: exactly once per device, the first time a team is
// away (a completion the player may walk away from), the game may offer
// the ask in context. Whatever the player answers — on, or not now —
// the offer is resolved on this device forever and never nags again.
// Turning it on in Settings resolves it too.

/** The browser's standing answer. "default" = never asked. */
export type NotificationState = "granted" | "denied" | "default" | "unsupported";

type Listener = () => void;
const listeners = new Set<Listener>();

function announce() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      /* a listener must never break the ask */
    }
  }
}

/** Subscribe to permission-state changes (asks answered, focus re-reads). */
export function subscribeNotificationState(fn: Listener): () => void {
  listeners.add(fn);
  watchFocusOnce();
  return () => listeners.delete(fn);
}

/** The true current state, read from the browser every time. */
export function notificationState(): NotificationState {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  const p = (window as unknown as { Notification: { permission: string } }).Notification.permission;
  if (p === "granted" || p === "denied" || p === "default") return p;
  return "unsupported";
}

/** useSyncExternalStore-shaped snapshot: the state string itself. */
export function getNotificationSnapshot(): NotificationState {
  return notificationState();
}

let focusWatched = false;
function watchFocusOnce() {
  if (focusWatched || typeof window === "undefined") return;
  focusWatched = true;
  let last = notificationState();
  const recheck = () => {
    // A player can change the answer in the browser's site settings
    // while the game sits open — the next focus must tell the truth.
    const now = notificationState();
    if (now !== last) {
      last = now;
      announce();
    }
  };
  window.addEventListener("focus", recheck);
  document.addEventListener("visibilitychange", recheck);
}

/**
 * The ask itself — the browser's own prompt. Only ever called from a
 * player's tap. Resolves with the state the browser landed on.
 */
export async function requestNotificationPermission(): Promise<NotificationState> {
  if (notificationState() === "unsupported") return "unsupported";
  try {
    await (window as unknown as { Notification: { requestPermission(): Promise<string> } })
      .Notification.requestPermission();
  } catch {
    /* an old callback-shaped browser may throw — the re-read tells the truth */
  }
  announce();
  return notificationState();
}

/**
 * Show one notification on this device. Only fires when permission is
 * granted; returns whether anything was actually shown, so callers
 * never claim a call-out that didn't happen.
 */
export async function showGameNotification(
  title: string,
  body?: string,
): Promise<boolean> {
  if (notificationState() !== "granted") return false;
  const options: NotificationOptions = {
    body,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
  };
  try {
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration("/");
      if (reg) {
        await reg.showNotification(title, options);
        return true;
      }
    }
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

// ---- the one contextual ask ----------------------------------------------

/** Device record: the contextual ask was answered here, one way or the other. */
export const NOTIF_ASK_KEY = "dse.notifAsk.v1";

function askStored(): boolean {
  try {
    if (typeof localStorage === "undefined") return false;
    return localStorage.getItem(NOTIF_ASK_KEY) !== null;
  } catch {
    return false;
  }
}

/**
 * True once the contextual ask has no job left on this device: it was
 * answered, or the permission is already decided (granted anywhere —
 * including the Settings door — or denied at the browser).
 */
export function notifAskResolved(): boolean {
  if (askStored()) return true;
  const s = notificationState();
  return s === "granted" || s === "denied" || s === "unsupported";
}

/** Record the answer on this device. The ask never fires again here. */
export function resolveNotifAsk(): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(NOTIF_ASK_KEY, "1");
    }
  } catch {
    /* a device that refuses storage gets the session's word instead */
  }
  announce();
}
