// web-push.d.ts — the slice of the `web-push` package this game uses.
//
// web-push v4 ships plain ESM JavaScript with no bundled typings. The
// sender (game/push-send.ts) and the key tooling use exactly three
// functions; they are declared here, narrowly and truthfully, rather
// than pulling a community @types package written against v3's wider
// surface. If the game ever needs more of the library, widen this
// declaration in the same pass — never reach past it with a cast.
declare module "web-push" {
  export interface PushSubscriptionKeys {
    p256dh: string;
    auth: string;
  }
  export interface PushSubscription {
    endpoint: string;
    expirationTime?: number | null;
    keys: PushSubscriptionKeys;
  }
  export interface SendResult {
    statusCode: number;
    body: string;
    headers: Record<string, string>;
  }
  export function generateVAPIDKeys(): { publicKey: string; privateKey: string };
  export function setVapidDetails(subject: string, publicKey: string, privateKey: string): void;
  export function sendNotification(
    subscription: PushSubscription,
    payload?: string | Buffer | null,
    options?: { TTL?: number; urgency?: "very-low" | "low" | "normal" | "high"; topic?: string },
  ): Promise<SendResult>;
}
