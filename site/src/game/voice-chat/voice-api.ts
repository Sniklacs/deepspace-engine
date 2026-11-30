// voice-api.ts — the voice comms doors the client knocks on.
//
// Four server functions in the chat-api mould: zod at the door, every
// rule in voice-server.ts. The sync is the heartbeat, the roster and
// the signaling mailbox in ONE round trip (chatSyncFn's shape), on a
// ~2 s beat that runs ONLY while a room is joined and a comms surface
// is looking — voice is never folded into the 4 s state poll, and a
// player who never joins a room never pays for one.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { voiceLeave, voiceRooms, voiceSignal, voiceSync, type VoiceResult } from "./voice-server";

export type { VoiceResult } from "./voice-server";

export const voiceRoomsFn = createServerFn({ method: "POST" })
  .validator(z.object({ token: z.string() }))
  .handler(async ({ data }): Promise<VoiceResult> => voiceRooms({ token: data.token }));

export const voiceSyncFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      token: z.string(),
      roomKey: z.string().max(128),
      /** the caller's own proof verdict + track flag, from their client */
      open: z.boolean(),
      trackLive: z.boolean(),
    })
  )
  .handler(
    async ({ data }): Promise<VoiceResult> =>
      voiceSync({ token: data.token, roomKey: data.roomKey, open: data.open, trackLive: data.trackLive })
  );

export const voiceLeaveFn = createServerFn({ method: "POST" })
  .validator(z.object({ token: z.string(), roomKey: z.string().max(128) }))
  .handler(async ({ data }): Promise<VoiceResult> => voiceLeave({ token: data.token, roomKey: data.roomKey }));

export const voiceSignalFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      token: z.string(),
      roomKey: z.string().max(128),
      toAccount: z.string().max(128),
      kind: z.enum(["offer", "answer", "ice"]),
      payload: z.string().max(65_536),
    })
  )
  .handler(
    async ({ data }): Promise<VoiceResult> =>
      voiceSignal({ token: data.token, roomKey: data.roomKey, toAccount: data.toAccount, kind: data.kind, payload: data.payload })
  );
