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
// WHAT THIS MODULE IS NOT, ALONE: the whole of Web Push. The display
// layer below can only show a notification while the game is alive on
// the device (open tab or installed app in the background). TRUE push
// — the game closed and still called — arrived Nov 24 2026 (strike
// notifications): the subscription half lives at the bottom of this
// file (subscribePush / unsubscribePush / syncPushSubscription), the
// keys + sender live server-side (game/push-send.ts), and the 'push'
// handler stands in public/sw.js. The two halves meet only at the
// subscription: this layer registers the device, the server calls it.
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

// ---- Web Push subscription — the closed-game door -------------------------
//
// The subscription is a DEVICE record: this browser, this account.
// It is created only after the player grants the permission (the ask
// above is the only road in), through the two existing doors — the
// contextual ask's "turn on" and the Settings row — plus a silent
// visit-time sync for a player who granted before push existed. The
// Settings off switch (unsubscribePush) is a device opt-out the sync
// honors until a door tap turns it on again.
//
// Where PushManager does not exist (an iOS browser tab, the APK's
// WebView), every function here stands down silently — the local
// display layer above keeps working there, and nothing pretends a
// closed game can be called on a door that isn't there.

/** Device record: the player turned phone call-outs OFF here. */
export const PUSH_OPTOUT_KEY = "dse.pushOptOut.v1";

export type PushSyncResult =
  | "subscribed" // this device is registered with the server
  | "unsubscribed" // this device was registered and now is not
  | "off" // the device opt-out stands (Settings off switch)
  | "down" // push cannot stand here right now (no keys, no grant, a failed call)
  | "unsupported"; // no PushManager on this browser at all

/** The server-fn seam, shaped for the tests: the doors call with the
 *  real fns (defaultPushApi), the suite passes fakes. */
export interface PushApi {
  getConfig(token: string): Promise<{ ok: boolean; publicKey: string | null }>;
  subscribe(
    token: string,
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
  ): Promise<{ ok: boolean }>;
  unsubscribe(token: string, endpoint: string): Promise<{ ok: boolean }>;
}

const defaultPushApi: PushApi = {
  async getConfig(token) {
    const { getPushConfigFn } = await import("../api");
    const res = await getPushConfigFn({ data: { token } });
    return { ok: res.ok, publicKey: res.publicKey ?? null };
  },
  async subscribe(token, subscription) {
    const { subscribePushFn } = await import("../api");
    const res = await subscribePushFn({ data: { token, subscription } });
    return { ok: res.ok };
  },
  async unsubscribe(token, endpoint) {
    const { unsubscribePushFn } = await import("../api");
    const res = await unsubscribePushFn({ data: { token, endpoint } });
    return { ok: res.ok };
  },
};

interface PushSubscriptionLike {
  endpoint: string;
  toJSON(): { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  unsubscribe(): Promise<boolean>;
}
interface PushManagerLike {
  getSubscription(): Promise<PushSubscriptionLike | null>;
  subscribe(options: { userVisibleOnly: boolean; applicationServerKey: Uint8Array }): Promise<PushSubscriptionLike>;
}
interface RegistrationLike {
  pushManager?: PushManagerLike;
}

async function pushRegistration(): Promise<RegistrationLike | null> {
  try {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
    const reg = (await navigator.serviceWorker.getRegistration("/")) as RegistrationLike | undefined;
    return reg ?? null;
  } catch {
    return null;
  }
}

function pushSupported(reg: RegistrationLike | null): reg is RegistrationLike & { pushManager: PushManagerLike } {
  return !!reg && !!reg.pushManager && typeof reg.pushManager.subscribe === "function";
}

export function pushOptedOut(): boolean {
  try {
    if (typeof localStorage === "undefined") return false;
    return localStorage.getItem(PUSH_OPTOUT_KEY) !== null;
  } catch {
    return false;
  }
}

function setPushOptOut(off: boolean): void {
  try {
    if (typeof localStorage === "undefined") return;
    if (off) localStorage.setItem(PUSH_OPTOUT_KEY, "1");
    else localStorage.removeItem(PUSH_OPTOUT_KEY);
  } catch {
    /* a device that refuses storage simply re-syncs next visit */
  }
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalized);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function subscriptionPayload(
  sub: PushSubscriptionLike,
): { endpoint: string; keys: { p256dh: string; auth: string } } | null {
  const json = sub.toJSON();
  const endpoint = json.endpoint ?? sub.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!endpoint || !p256dh || !auth) return null;
  return { endpoint, keys: { p256dh, auth } };
}

/**
 * The door action: the player just granted (or re-affirmed) the
 * permission at one of the two ask doors. Clears the device opt-out,
 * subscribes this browser, and binds the subscription to the account
 * server-side. Never throws; the result says honestly what stands.
 */
export async function subscribePush(
  token: string,
  api: PushApi = defaultPushApi,
): Promise<PushSyncResult> {
  try {
    if (notificationState() !== "granted") return "down";
    const reg = await pushRegistration();
    if (!pushSupported(reg)) return "unsupported";
    setPushOptOut(false);
    const config = await api.getConfig(token);
    if (!config.ok || !config.publicKey) return "down"; // this world carries no keys
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(config.publicKey),
      });
    }
    const payload = subscriptionPayload(sub);
    if (!payload) return "down";
    const res = await api.subscribe(token, payload);
    return res.ok ? "subscribed" : "down";
  } catch {
    return "down";
  }
}

/**
 * The visit-time sync: for a player who granted the permission before
 * push existed (or on a second device), subscribe quietly — no prompt,
 * no nag. Honors the Settings opt-out absolutely: off stays off until
 * a door tap turns it back on.
 */
export async function syncPushSubscription(
  token: string,
  api: PushApi = defaultPushApi,
): Promise<PushSyncResult> {
  if (pushOptedOut()) return "off";
  return subscribePush(token, api);
}

/**
 * The Settings off switch: this device stops being called. Sets the
 * opt-out (so the visit sync cannot quietly undo the player's word),
 * unsubscribes the browser, and unbinds the endpoint server-side —
 * best-effort on the server leg; the sender's 410-prune is the backstop.
 */
export async function unsubscribePush(
  token: string,
  api: PushApi = defaultPushApi,
): Promise<PushSyncResult> {
  setPushOptOut(true);
  try {
    const reg = await pushRegistration();
    if (!pushSupported(reg)) return "unsupported";
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return "unsubscribed";
    const endpoint = sub.endpoint;
    try {
      await sub.unsubscribe();
    } catch {
      /* the server unbind below still stands */
    }
    await api.unsubscribe(token, endpoint).catch(() => ({ ok: false }));
    return "unsubscribed";
  } catch {
    return "down";
  }
}
