// ReinforceCallCard — the JOIN card inside a Call for Reinforcements
// chat message (owner 2026-11-11).
//
// The call OVERRIDES: it renders as a priority card in whatever chat
// it landed in (world or the alliance floor), not as one more line of
// text. The JOIN button opens THREE DOORS (owner 2026-11-11):
//
//   1. GO BY YOURSELF — your own travel, right now: get on comms (the
//      alliance / rally voice rooms live in the comms window), fly
//      the globe to the caller when the call carries coords, and
//      march/fly your own way in. Solo joining is TRAVELING the whole
//      way — real distance, real time, and the joiner may be nowhere
//      near the caller. These seams are real and work today.
//   2. JOIN THE RALLY — a rally already gathering for this fight
//      (its clock already running). LIVE (rally finish, Nov 12 2026):
//      the shell publishes the open muster rallies (rally-board-store);
//      tapping one opens its rally window, whose join door posts the
//      real rallyMusterJoinFn — judged server-side like every join.
//   3. CREATE A RALLY — LIVE: the door asks the Play page for the
//      rally board (rally-entry store) and lands on the Alliance tab,
//      where the creation form stands.
//
// What is NOT here, on purpose: an invented rally backend. The doors
// ride the real muster system (game/war/rally-muster.ts).

import { useState, useSyncExternalStore } from "react";
import { useT } from "../i18n/I18n";
import { openWindow } from "../../game/windows/window-store";
import { requestGlobeFocus } from "../../game/globe-focus-store";
import { requestRallyBoard } from "../../game/rally-entry";
import {
  rallyBoardServerSnapshot,
  rallyBoardSnapshot,
  subscribeRallyBoard,
} from "../../game/war/rally-board-store";
import { sound } from "../../game/sound";
import type { ReinforceCall } from "../../game/chat/reinforce-call";

type Door = "solo" | "join" | "create";

export function ReinforceCallCard({ call }: { call: ReinforceCall }) {
  const t = useT();
  const [door, setDoor] = useState<Door | null>(null);
  const openRallies = useSyncExternalStore(subscribeRallyBoard, rallyBoardSnapshot, rallyBoardServerSnapshot);
  const pick = (d: Door) => {
    sound.click();
    setDoor((cur) => (cur === d ? null : d));
  };
  const doorBtn =
    "flex min-h-[44px] items-center justify-center rounded-lg border px-3 text-[12px] font-bold active:scale-[0.97]";
  return (
    <div
      data-testid="chat-reinforce-card"
      className="w-[15rem] max-w-full rounded-2xl border border-rose-400/60 bg-rose-500/10 px-3 py-2.5"
    >
      <p className="text-[12px] font-black uppercase tracking-wider text-rose-200">
        🆘 {t("cmd.join.title", "Call for reinforcements")}
      </p>
      <p className="mt-1 text-[12px] leading-snug text-text-1">
        <bdi>{call.place}</bdi>
      </p>
      <p className="text-[11px] leading-snug text-text-3">
        <bdi>{call.fight}</bdi>
      </p>
      <div className="mt-2 flex flex-col gap-1.5" data-testid="chat-reinforce-doors">
        <button
          type="button"
          onClick={() => pick("solo")}
          data-testid="chat-reinforce-door-solo"
          aria-expanded={door === "solo"}
          className={`${doorBtn} ${door === "solo" ? "border-rose-300/80 bg-rose-400/30 text-rose-50" : "border-rose-300/50 bg-rose-400/15 text-rose-100"}`}
        >
          {t("cmd.join.doorSolo", "⚔ Go by yourself")}
        </button>
        <button
          type="button"
          onClick={() => pick("join")}
          data-testid="chat-reinforce-door-join"
          aria-expanded={door === "join"}
          className={`${doorBtn} ${door === "join" ? "border-amber-300/80 bg-amber-400/25 text-amber-50" : "border-amber-300/40 bg-amber-400/10 text-amber-100"}`}
        >
          {t("cmd.join.doorJoin", "🚩 Join the rally")}
        </button>
        <button
          type="button"
          onClick={() => pick("create")}
          data-testid="chat-reinforce-door-create"
          aria-expanded={door === "create"}
          className={`${doorBtn} ${door === "create" ? "border-amber-300/80 bg-amber-400/25 text-amber-50" : "border-amber-300/40 bg-amber-400/10 text-amber-100"}`}
        >
          {t("cmd.join.doorCreate", "🚩 Create a rally")}
        </button>
      </div>

      {door === "solo" && (
        <div className="mt-2 flex flex-col gap-1.5" data-testid="chat-reinforce-solo">
          <p className="text-[11px] leading-snug text-rose-100/90">
            {t("cmd.join.travelTruth", "Going yourself means traveling the whole way — real distance, real time. You may be nowhere near him: march a column or fly your ship to his ground, and it takes the time it takes.")}
          </p>
          <button
            type="button"
            onClick={() => {
              sound.click();
              openWindow("comms");
            }}
            data-testid="chat-reinforce-comms"
            className="flex min-h-[44px] items-center justify-center rounded-lg border border-cyan-300/50 bg-cyan-300/15 px-3 text-[12px] font-bold text-cyan-100 active:scale-[0.97]"
          >
            {t("cmd.join.comms", "🎙 Get on comms")}
          </button>
          {typeof call.lat === "number" && typeof call.lon === "number" && (
            <button
              type="button"
              onClick={() => {
                sound.click();
                requestGlobeFocus(call.lat!, call.lon!);
              }}
              data-testid="chat-reinforce-fly"
              className="flex min-h-[44px] items-center justify-center rounded-lg border border-sky-300/50 bg-sky-300/15 px-3 text-[12px] font-bold text-sky-100 active:scale-[0.97]"
            >
              {t("cmd.join.fly", "📍 Fly the globe there")}
            </button>
          )}
          <p className="text-[11px] leading-snug text-text-3">
            {t("cmd.join.march", "To march: open your beachhead view, pick the caller's ground, and send a column — your troops arrive when they arrive.")}
          </p>
        </div>
      )}
      {door === "join" && (
        <div className="mt-2 flex flex-col gap-1.5" data-testid="chat-reinforce-join">
          {openRallies.length === 0 ? (
            <p className="text-[11px] leading-snug text-amber-100/90" data-testid="chat-reinforce-join-note">
              {t("cmd.join.rallyNone", "No rally is gathering right now. Rallies muster on the Alliance board: you travel to the muster point before the clock runs out, and at zero the rally jumps everyone who made it into the fight together. For now: go by yourself, or open door three and call one yourself.")}
            </p>
          ) : (
            openRallies.map((r) => (
              <button
                key={r.id}
                type="button"
                data-testid={`chat-reinforce-join-${r.id}`}
                onClick={() => {
                  sound.click();
                  openWindow("rally", { key: r.id, props: { rallyId: r.id }, titleFallback: r.name });
                }}
                className="flex min-h-[44px] flex-col items-start justify-center rounded-lg border border-amber-300/50 bg-amber-400/15 px-3 py-1.5 text-left text-[12px] font-bold text-amber-50 active:scale-[0.97]"
              >
                <span>📯 {r.name} — {r.taken}/{r.seats}</span>
                <span className="text-[11px] font-normal text-amber-100/90">
                  {r.musterLabel} → {r.worldName ? `${r.worldName} · ` : ""}{r.targetLabel}
                </span>
              </button>
            ))
          )}
        </div>
      )}
      {door === "create" && (
        <div className="mt-2 flex flex-col gap-1.5" data-testid="chat-reinforce-create">
          <p className="text-[11px] leading-snug text-amber-100/90">
            {t("cmd.join.rallyCreate", "Call the rally yourself: pick the muster and the target, set the clock, and your alliance travels in real time — at zero, everyone who made the muster jumps into the fight together. The board is on the Alliance page.")}
          </p>
          <button
            type="button"
            onClick={() => {
              sound.click();
              requestRallyBoard();
            }}
            data-testid="chat-reinforce-open-board"
            className="flex min-h-[44px] items-center justify-center rounded-lg border border-amber-300/50 bg-amber-400/15 px-3 text-[12px] font-bold text-amber-50 active:scale-[0.97]"
          >
            {t("cmd.join.openBoard", "📯 Open the rally board")}
          </button>
        </div>
      )}
    </div>
  );
}
