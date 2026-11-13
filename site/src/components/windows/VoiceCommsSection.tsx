// VoiceCommsSection — VOICE COMMS (owner 2026-11-08; wave 2 build):
// the room, the roster with its VERIFIED-OPEN reads, my switch, my
// meter. One component, mounted by the comms window (every main play
// surface via the 📻 FAB) and by the battle VoiceConsole (where a
// player fights) — the read and the toggle are the same everywhere.
//
// WHAT THE PLAYER SEES, by doctrine:
//   · the room they stand in and who else is in it;
//   · for each member, whether their mic is VERIFIED OPEN — a proof
//     their own client re-earns continuously — or not; media standing
//     named honestly (live / connecting / unreachable: no relay);
//   · their own switch: one button, THEIR hand alone. Open is never
//     assumed — the line under it says whether the mic is verified
//     live right now, and if not, exactly why not in one plain line;
//   · the meter, moving on real input — the visible half of the proof.
// Nothing here mutes or unmutes: the button calls the store's switch,
// which only the player's tap (here) or his own voice (the wake ear)
// ever calls.

import { useEffect, useSyncExternalStore } from "react";
import {
  joinVoiceRoom,
  leaveVoiceRoom,
  refreshVoiceRooms,
  setVoiceSwitch,
  subscribeVoice,
  voiceServerSnapshot,
  voiceSnapshot,
} from "../../game/voice-chat/voice-store";
import { voiceRoomKey } from "../../game/voice-chat/voice-room";
import { useT } from "../i18n/I18n";

export function VoiceCommsSection({ compact = false }: { compact?: boolean }) {
  const t = useT();
  const voice = useSyncExternalStore(subscribeVoice, voiceSnapshot, voiceServerSnapshot);

  useEffect(() => {
    refreshVoiceRooms();
  }, []);

  const inRoom = voice.roomKey !== null;
  const myRow = voice.members.find((m) => m.accountId === voice.meAccountId);

  return (
    <div className="flex-none border-b border-white/10 px-3 py-2" data-testid="vchat-section">
      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.22em] text-emerald-200/80">
        🎧 {t("vchat.title")}
      </p>

      {!inRoom ? (
        voice.rooms.length > 0 ? (
          <div className="space-y-1">
            {voice.rooms.map((room) => (
              <div
                key={voiceRoomKey(room)}
                className="flex items-center justify-between gap-2 rounded-md border border-white/10 bg-black/30 px-2 py-1"
              >
                <span className="text-[12px] font-semibold text-zinc-200">
                  {t(room.kind === "alliance" ? "vchat.roomAlliance" : "vchat.roomRally", { name: room.name })}
                </span>
                <button
                  type="button"
                  data-testid="vchat-join"
                  data-room={voiceRoomKey(room)}
                  onClick={() => joinVoiceRoom(room)}
                  className="min-h-[44px] flex-none rounded-lg border border-emerald-300/40 bg-emerald-950/70 px-3 text-[12px] font-bold text-emerald-100 active:scale-[0.97]"
                >
                  {t("vchat.join")}
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[12px] text-zinc-500" data-testid="vchat-nogroup">
            {t("vchat.noGroup")}
          </p>
        )
      ) : (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-bold text-emerald-100" data-testid="vchat-room-name">
              {voice.roomName}
            </span>
            <button
              type="button"
              data-testid="vchat-leave"
              onClick={() => leaveVoiceRoom()}
              className="min-h-[44px] flex-none rounded-lg border border-white/20 bg-black/50 px-3 text-[12px] font-bold text-zinc-200 active:scale-[0.97]"
            >
              {t("vchat.leave")}
            </button>
          </div>

          {/* my switch + the verified-open read + the live meter */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="vchat-toggle"
              data-open={voice.micOpen ? "yes" : "no"}
              data-proven={voice.provenOpen ? "yes" : "no"}
              aria-pressed={voice.micOpen}
              onClick={() => setVoiceSwitch(!voice.micOpen)}
              className={`flex min-h-[44px] flex-none items-center gap-1.5 rounded-lg border px-3 text-[12px] font-bold active:scale-[0.97] ${
                voice.provenOpen
                  ? "border-emerald-300/60 bg-emerald-950/70 text-emerald-100"
                  : voice.micOpen
                    ? "border-amber-300/50 bg-amber-950/50 text-amber-100"
                    : "border-white/20 bg-black/50 text-zinc-200"
              }`}
            >
              🎙 {voice.micOpen ? t("vchat.close") : t("vchat.open")}
            </button>
            <div className="min-w-0 flex-1">
              <div
                className="h-2 overflow-hidden rounded bg-black/60"
                role="meter"
                aria-label={t("vchat.title")}
                data-testid="vchat-meter"
                data-level={voice.level.toFixed(2)}
              >
                <div
                  className={`h-full ${voice.provenOpen ? "bg-emerald-400" : "bg-zinc-500"}`}
                  style={{ width: `${Math.min(100, Math.round(voice.level * 100))}%` }}
                />
              </div>
              <p
                className="mt-0.5 text-[11px] font-semibold text-zinc-300"
                data-testid="vchat-read"
                data-proven={voice.provenOpen ? "yes" : "no"}
              >
                {voice.provenOpen
                  ? t("vchat.verifiedOpen")
                  : voice.micOpen
                    ? voice.gap === "permission"
                      ? t("vchat.permDenied")
                      : voice.gap === "no-track"
                        ? t("vchat.noMic")
                        : t("vchat.notVerified")
                    : t("vchat.notVerified")}
              </p>
            </div>
          </div>
          {!voice.micOpen &&
            (voice.wakeAvailable ? (
              <p className="text-[11px] text-zinc-400" data-testid="vchat-wake">
                {t("vchat.wakeListening")}
              </p>
            ) : (
              <p className="text-[11px] text-amber-200/80" data-testid="vchat-wake-off">
                {t("vchat.noSpeech")}
              </p>
            ))}
          {/* WHICH NET IS WHICH (owner's live report, Nov 13 2026):
              this mic feeds the ROOM — other players, never the
              game's command ear. While it stands open, the line says
              so plainly, so nobody broadcasts orders into an empty
              room believing the game is listening. */}
          {voice.micOpen && (
            <p className="text-[11px] font-semibold text-amber-100/90" data-testid="vchat-ear-off">
              {t("vchat.roomEarOff")}
            </p>
          )}

          {/* the roster — presence + the proven read, media named */}
          <div className="space-y-1" data-testid="vchat-roster">
            {voice.members.map((m) => {
              const mine = m.accountId === voice.meAccountId;
              return (
                <div
                  key={m.accountId}
                  data-testid="vchat-member"
                  data-account={m.accountId}
                  data-open={m.open ? "yes" : "no"}
                  className="flex items-center justify-between gap-2 rounded-md border border-white/10 bg-black/30 px-2 py-1"
                >
                  <span className="text-[12px] font-semibold text-zinc-200">
                    {mine ? `${m.colonyName} (${t("vchat.you")})` : m.colonyName}
                  </span>
                  <span
                    className={`text-[11px] font-bold ${m.open ? "text-emerald-300" : "text-zinc-500"}`}
                  >
                    {m.open ? "🎙" : "—"}
                    {!mine && m.media === "live"
                      ? ` ${t("vchat.peerLive")}`
                      : !mine && m.media === "connecting"
                        ? ` ${t("vchat.peerConnecting")}`
                        : !mine && m.media === "unreachable"
                          ? ` ${t("vchat.peerUnreachable")}`
                          : !mine && m.open
                            ? ` ${t("vchat.peerPresent")}`
                            : ""}
                  </span>
                </div>
              );
            })}
            {voice.members.length === 0 && (
              <p className="text-[12px] text-zinc-500">{myRow ? "" : t("vchat.roomNone")}</p>
            )}
          </div>
          {voice.syncError && (
            <p className="text-[11px] text-amber-200" data-testid="vchat-sync-error">
              {t("vchat.notVerified")}
            </p>
          )}
        </div>
      )}
      {compact && inRoom && (
        <p className="mt-1 text-[11px] text-zinc-500">
          {voice.members.filter((m) => m.open).length}/{voice.members.length} 🎙
        </p>
      )}
    </div>
  );
}
