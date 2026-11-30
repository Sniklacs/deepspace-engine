// AppShell — the game's frame: ribbon (sticky top) · screen body · bottom nav.
//
// game-ui-shell-spec §1.1 (the skeleton) with ONE deliberate structural note:
// the `<main>` element stays inside each screen (the shell's body region is the
// `#screen` wrapper), so there is exactly one `<main>` per screen and never a
// `<main>` inside a `<main>`. Everything else is the spec's skeleton:
//
//   • the ribbon is `sticky` (never auto-hiding) and the nav is `fixed`;
//   • `.shell-body` reserves nav + dock + safe-area + 16px, so NO in-flow
//     element — least of all The Fall's narration plate — can ever be parked
//     under the nav (that is what makes §8.1 structural, not a promise);
//   • the body never scrolls horizontally (`overflow-x: clip` on `.app-shell`);
//   • the chat dock's room is reserved by `--dock-h` (0px today) and the dock
//     renders nothing in v1 (§1.6);
//   • one navigation, ever: this replaced the old web header in the same commit.
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import Ribbon from "./Ribbon";
import BottomNav from "./BottomNav";
import OriginBackBar from "./OriginBackBar";
import SiteFooter from "./SiteFooter";
import ChatDock from "./ChatDock";
import { WindowHost, type WindowCtx } from "../windows/WindowHost";
import { HelpGuideButton, HelpGuideHost } from "../tutorial/HelpGuide";
import { openWindow, isWindowOpen, subscribeWindows, windowSnapshot, windowServerSnapshot } from "../../game/windows/window-store";
import {
  commsChannelServerSnapshot,
  commsChannelSnapshot,
  subscribeComms,
} from "../../game/comms-store";
import {
  chatServerSnapshot,
  chatSnapshot,
  subscribeChat,
} from "../../game/chat/chat-store";
import { battleGoing } from "../../game/battles-window";
import { rallyBeingCalled, standingRallyCount } from "../../game/rallies-window";
import { liveFights } from "../../game/nav-badges";
import { resolvePresence } from "../../game/presence";
import {
  ackReinforceCalls,
  callAckAt,
  commsIncoming,
  latestReinforceCallAt,
} from "../../game/comms-incoming";
import { useTutorial } from "../../game/tutorial/ui-store";
import {
  groundModeServerSnapshot,
  groundModeSnapshot,
  subscribeGroundMode,
} from "../../game/ground-mode";
import { buildRoutableBattles } from "../../game/war/comms-router";
import { publishRoutableBattles } from "../../game/war/comms-router-store";
import { buildOpenRallies, publishOpenRallies } from "../../game/war/rally-board-store";
import { sound } from "../../game/sound";
import type { Tab } from "../../game/nav-slots";
import type { NavBadge } from "../../game/nav-badges";
import type { GameState } from "../../game/types";
import { useT } from "../i18n/I18n";
import type { GameResult } from "../../game/api";
import FloatingHelpButton from "../FloatingHelp";
import { useShellKeys } from "../use-shell-keys";

type Act = (fn: () => Promise<GameResult>, label: string) => void;

export default function AppShell({
  state,
  tab,
  isWide = false,
  unread,
  busy = false,
  badges,
  onSwitch,
  onIdentity,
  onSettings,
  onLedger,
  onLearn,
  onHall,
  onOracle,
  onUnbound,
  onReports,
  onMailbox,
  onOpenStores,
  onAlertGo,
  onBack,
  backTarget,
  children,
  windowCtx,
  token,
  onAction,
}: {
  state: GameState;
  tab: Tab;
  /** `data-shell-layout` switch (§7) — the wide case is CSS-only, not this slice */
  isWide?: boolean;
  unread: number;
  busy?: boolean;
  badges: Record<string, NavBadge>;
  onSwitch: (t: Tab) => void;
  onIdentity: () => void;
  /** THE SETTINGS DOOR (owner, Nov 8 2026) — opens the Settings sheet */
  onSettings: () => void;
  onLedger: () => void;
  /** THE LEARN DOOR (owner 2026-10-17) — opens the Learn overlay */
  onLearn: () => void;
  /** THE GAME HALL DOOR (owner 2026-10-17) — opens the Game Hall overlay */
  onHall: () => void;
  /** THE ORACLE HALL DOOR (owner 2026-10-22) — opens the Oracle Hall overlay */
  onOracle: () => void;
  /** THE UNBOUND PAGE DOOR (owner 2026-11-26) — opens the Unbound Page overlay */
  onUnbound: () => void;
  onReports: () => void;
  /** opens the mailbox sheet (owner 2026-10-03) */
  onMailbox: () => void;
  onOpenStores: () => void;
  onAlertGo: () => void;
  /**
   * THE ORIGIN LAW (owner 2026-10-24): Back walks one step back along
   * the trail the player actually travelled (game/nav-origin.ts). The
   * shell draws the control in the header area of every scroll page;
   * the two fixed-stage scenes are the exceptions — the World stage
   * carries the same control as a pill in its own door cluster (wired
   * by play.tsx through WorldMapView), and the Cradle stage is the
   * game's home, where every close-door already lands. Null = no
   * honest back to offer from here (e.g. standing on the fallback).
   */
  onBack?: () => void;
  backTarget?: Tab | null;
  children: ReactNode;
  /**
   * The window framework's game context (owner 2026-10-01): EVE-style windows
   * mount here, in the frame, so they survive tab switches and route changes.
   * Windows never auto-close — the store is the truth.
   */
  windowCtx?: WindowCtx | null;
  /** auth token for the floating help button's one-tap actions */
  token?: string;
  /** server-action poster for the floating help button */
  onAction?: Act;
}) {
  const t = useT();
  const comms = useSyncExternalStore(subscribeComms, commsChannelSnapshot, commsChannelServerSnapshot);
  // THE FLOATING BATTLES BUTTON (owner 2026-11-11/12): Battles left
  // the bottom nav; this button stands on every shell surface, and
  // its battle-going skin + flash derive from the SAME state the
  // Battles tab lists (game/battles-window.ts) — a live fight, or the
  // guided battle standing open — never a local flag.
  const tut = useTutorial();
  const liveBattles = liveFights(state);
  const battlesGoing = battleGoing(state, tut.battleOpen);
  // THE FLOATING RALLIES BUTTON (owner 2026-11-20): the 📯 rides the
  // same stack one band above Battles, and its flash + count derive
  // from the SAME rows the Rallies window lists
  // (game/rallies-window.ts) — it flashes while a rally is being
  // called that the player has not joined (the comms-flash
  // discipline: a real signal, dying by its own acknowledgement),
  // and the badge counts every rally standing.
  const ralliesStanding = standingRallyCount(state);
  const rallyCalling = rallyBeingCalled(state, Date.now());
  // THE COMMS BUTTON'S FLASH (owner 2026-11-11, AUDIO PRIORITY LAW):
  // the 📻 flashes on a real incoming signal — unseen pokes (presence
  // truth), unread chat (the chat store's counts), or a reinforcement
  // call standing unacknowledged in the world feed
  // (game/comms-incoming.ts). Each dies by its own acknowledgement.
  const chat = useSyncExternalStore(subscribeChat, chatSnapshot, chatServerSnapshot);
  useSyncExternalStore(subscribeWindows, windowSnapshot, windowServerSnapshot);
  const chatUnreadTotal = Object.values(chat.unread).reduce((a, b) => a + b, 0);
  const latestCallAt = latestReinforceCallAt(chat.messages, chat.me);
  const incoming = commsIncoming({
    pokesUnseen: resolvePresence({ presence: state.presence ?? null }, Date.now()).pokesUnseen,
    chatUnreadTotal,
    latestCallAt,
    callAckAt: callAckAt(),
  });
  const commsWindowOpen = isWindowOpen("comms");
  // A call is acknowledged by LOOKING: the comms window or the chat
  // standing open stamps the newest call as seen, and the flash dies.
  useEffect(() => {
    if (latestCallAt > 0 && (commsWindowOpen || chat.open)) ackReinforceCalls(latestCallAt);
  }, [latestCallAt, commsWindowOpen, chat.open]);
  // GROUND MODE (owner, Nov 6 2026 — "take the bar off the bottom
  // when I'm in ground mode, I don't want anything on there"): while
  // a ground stands, the bottom nav, the chat dock and the floating
  // buttons stand down; the ground owns the whole viewport. They
  // all return the moment the player leaves the ground.
  const groundMode = useSyncExternalStore(subscribeGroundMode, groundModeSnapshot, groundModeServerSnapshot);
  // THE SHELL KEYS (keyboard map, Nov 21 2026): Esc closes the top
  // window, B/H raise Battles/Rallies (the FABs' own calls), M jumps to
  // the star map (the Atlas's standing rule), Enter writes on comms,
  // V holds to talk. See components/use-shell-keys.ts.
  useShellKeys({ tab, groundMode, onSwitch });
  // THE ROUTER'S DIRECTORY (owner doctrine, Nov 11–12 2026): the
  // shell owns the freshest GameState, so it publishes the player's
  // routable battles (active war battles, arena excluded) for the
  // question-back comms router — the battle scene's routing lane
  // and every resolution read it from here. Rebuilt every render,
  // like the comms host's snapshot discipline: the directory the
  // router routes over is never staler than the frame.
  publishRoutableBattles(buildRoutableBattles(state));
  // THE OPEN-RALLY DIRECTORY (rally finish, Nov 12 2026): the same
  // discipline for the reinforcement JOIN card — the shell publishes
  // the muster rallies standing open so the card's "Join the rally"
  // door lists real rallies, never a guess.
  publishOpenRallies(buildOpenRallies(state));
  return (
    <div className="app-shell" data-shell-layout={isWide ? "wide" : "phone"} data-ground-mode={groundMode ? "on" : undefined}>
      {/* First focusable node (§3.6): straight to the screen, past the chrome. */}
      <a
        href="#screen"
        className="sr-only rounded-xl text-[13px] text-text-1 focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-[80] focus:border focus:border-line focus:bg-surf-2 focus:px-3 focus:py-2"
      >
        {t("app.skipToCradle")}
      </a>
      <Ribbon
        state={state}
        unread={unread}
        busy={busy}
        onIdentity={onIdentity}
        onSettings={onSettings}
        onLedger={onLedger}
        onLearn={onLearn}
        onHall={onHall}
        onOracle={onOracle}
        onUnbound={onUnbound}
        onReports={onReports}
        onMailbox={onMailbox}
        onOpenStores={onOpenStores}
        onAlertGo={onAlertGo}
      />
      <div id="screen" className="shell-body">
        {onBack && backTarget && tab !== "world" && tab !== "colony" ? (
          <OriginBackBar
            onBack={onBack}
            label={t("app.backTo", "Back to {place}", {
              place: t(`nav.${backTarget}`, backTarget),
            })}
          />
        ) : null}
        {children}
        {/* The quiet bottom line (owner 2026-10-24): the copyright notice
            and the About door, in flow at the foot of the screen body — the
            shell reserves the nav's room below it, so it is never parked
            under the fixed nav. */}
        <SiteFooter />
      </div>
      {/* The chat dock, in the stack the layout reserved for it: screen body,
          44px bar, nav. Its room is paid for by `--dock-h` (set by the bar
          itself), so it moves nothing — and during The Fall's height it is
          suppressed entirely: the story owns the screen, and a chat bar must not
          compete with the narrator (game-ui-shell-spec §1.6). */}
      <ChatDock suppressed={groundMode || state.prologue?.stage === "height"} />
      {!groundMode && <BottomNav tab={tab} onSwitch={onSwitch} badges={badges} />}
      {/* ATLAS (Hans Oct 11 2026): a floating globe button on every scene —
          one tap jumps to the world map from anywhere. Hidden on the world
          tab itself, where you're already there.
          STACK DISCIPLINE (owner 2026-10-14 — the dead-exit fix): the right
          column above the nav is a STACK, and this button owns the band
          above the help FAB (nav+16 … +72) and the window tray
          (nav+dock+8 … ~+44): bottom = nav + dock + 52px clears both for
          every state of the other floaters, so the Atlas can never be
          painted over by a sibling at the same z-index again. It sat at
          bottom-24 (96px) — dead center under the help button's box
          (80–136px), which renders later in this frame and won the tap. */}
      {tab !== "world" && !groundMode && (
        <button
          type="button"
          onClick={() => onSwitch("world")}
          aria-label={t("app.atlas", "Atlas — open the world map")}
          title={t("app.atlas", "Atlas — open the world map")}
          data-testid="atlas-fab"
          style={{ bottom: "calc(var(--spacing-nav) + var(--dock-h, 0px) + env(safe-area-inset-bottom, 0px) + 52px)" }}
          className="fab-dial fixed right-4 z-40 flex items-center justify-center rounded-full border border-amber-300/40 bg-[#141007]/90 text-2xl shadow-lg backdrop-blur-sm active:scale-95"
        >
          <span aria-hidden>🌍</span>
        </button>
      )}
      {/* COMMS (owner 2026-10-23 — "make it a floating button just like
          the world"): the 📻 rides the same right-column stack, one band
          above the Atlas (52 + the FAB size + 12 gap), and raises the comms
          window — the same channel, host and doors the battle console
          and the debrief strip drive, now reachable from every main
          play surface. It pulses while the channel's ear stands open.
          The battle scene keeps its own comms button; the full-screen
          battle (z-60) covers this stack while it stands.
          THE FAB SIZE (owner, Nov 12 2026 — the compact standard): the
          stack's buttons are .fab-dial — 44px at dial 1 in place of
          the fixed 56px — and the offsets below are computed from
          var(--fab-size) so the whole stack shrinks with the dial. */}
      {tab !== "world" && !groundMode && (
        <button
          type="button"
          onClick={() => {
            sound.click();
            openWindow("comms");
          }}
          aria-label={incoming.any ? t("comms.incoming", "Comms — incoming call") : t("comms.title", "Comms")}
          title={t("comms.title", "Comms")}
          data-testid="comms-fab"
          data-open={comms.open ? "yes" : "no"}
          data-incoming={incoming.any ? "yes" : "no"}
          style={{ bottom: "calc(var(--spacing-nav) + var(--dock-h, 0px) + env(safe-area-inset-bottom, 0px) + 64px + var(--fab-size, 2.75rem))" }}
          className={`fab-dial fixed right-4 z-40 flex items-center justify-center rounded-full border bg-[#0a141f]/90 text-2xl shadow-lg backdrop-blur-sm active:scale-95 ${
            incoming.any
              ? "report-blink border-amber-300/80"
              : comms.open
                ? "animate-pulse border-sky-300/60"
                : "border-sky-300/40"
          }`}
        >
          <span aria-hidden>📻</span>
        </button>
      )}
      {/* BATTLES (owner 2026-11-11/12 — off the bottom nav, onto every
          surface): the ⚔️ rides the same right-column stack one band
          above the comms button (52 + 2 × (the FAB size + 12 gap)). Unlike the
          Atlas and comms buttons it does NOT stand down on the world
          tab — a battle can call a commander home from anywhere, the
          map included. In ground mode the shell stack stands down as
          always; the ground carries its own Battles door (GroundView).
          Quiet while nothing fights; the moment a battle is going it
          wears the battle-going skin and FLASHES, with the live count
          standing on it — the same derivation the Battles window and
          the old nav badge read, so the three can never disagree. */}
      {!groundMode && (
        <button
          type="button"
          onClick={() => {
            sound.click();
            openWindow("battles");
          }}
          aria-label={
            battlesGoing && liveBattles > 0
              ? t("battlesWin.fabLive", "Battles — {n} live", { n: liveBattles })
              : t("battlesWin.fabLabel", "Battles")
          }
          title={t("battlesWin.fabLabel", "Battles")}
          data-testid="battles-fab"
          data-live={battlesGoing ? "yes" : "no"}
          // THE WORLD TAB'S RESERVED SLOT (owner 2026-11-13,
          // window-priority): the globe's own zoom stack stands at
          // its bottom-right corner — five 44px buttons ≈ 252px of
          // stage edge — and this button used to sit CONCENTRIC on
          // its Zoom out (12 drive taps aimed at Zoom out opened
          // Battles instead; field log Nov 13 16:55). On the world
          // tab the FAB lifts one full stack-height above its usual
          // band, into clear canvas: a floating shell button never
          // stands on a stage's own control stack.
          style={{ bottom: `calc(var(--spacing-nav) + var(--dock-h, 0px) + env(safe-area-inset-bottom, 0px) + 76px + (var(--fab-size, 2.75rem) * 2)${tab === "world" ? " + 264px" : ""})` }}
          className={`fab-dial fixed right-4 z-40 flex items-center justify-center rounded-full border text-2xl shadow-lg backdrop-blur-sm active:scale-95 ${
            battlesGoing
              ? "report-blink border-ember/80 bg-[#1c0f04]/95"
              : "border-white/25 bg-[#101018]/90"
          }`}
        >
          <span aria-hidden>⚔️</span>
          {liveBattles > 0 ? (
            <span
              aria-hidden="true"
              className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-ember px-1 text-[11px] font-bold tabular-nums text-black"
            >
              {liveBattles}
            </span>
          ) : null}
        </button>
      )}
      {/* RALLIES (owner 2026-11-20 — "rallies being called, rallies
          going on, things like that"): the 📯 rides the same
          right-column stack one band above the Battles button
          (52 + 3 × (the FAB size + 12 gap)), and like Battles it does
          NOT stand down on the world tab — a rally call reaches a
          commander anywhere, the map included, so it takes the same
          +264px lift over the globe's zoom stack there. In ground
          mode the shell stack stands down as always; the ground
          carries its own Rallies door (GroundView). Quiet while no
          rally is being called at him; while one is, it wears the
          calling skin and FLASHES, with the standing count on it —
          the same derivation the Rallies window lists, so the two
          can never disagree. */}
      {!groundMode && (
        <button
          type="button"
          onClick={() => {
            sound.click();
            openWindow("rallies");
          }}
          aria-label={
            rallyCalling
              ? t("ralliesWin.fabCalling", "Rallies — one is being called")
              : ralliesStanding > 0
                ? t("ralliesWin.fabLive", "Rallies — {n} standing", { n: ralliesStanding })
                : t("ralliesWin.fabLabel", "Rallies")
          }
          title={t("ralliesWin.fabLabel", "Rallies")}
          data-testid="rallies-fab"
          data-calling={rallyCalling ? "yes" : "no"}
          data-standing={ralliesStanding}
          style={{ bottom: `calc(var(--spacing-nav) + var(--dock-h, 0px) + env(safe-area-inset-bottom, 0px) + 88px + (var(--fab-size, 2.75rem) * 3)${tab === "world" ? " + 264px" : ""})` }}
          className={`fab-dial fixed right-4 z-40 flex items-center justify-center rounded-full border text-2xl shadow-lg backdrop-blur-sm active:scale-95 ${
            rallyCalling
              ? "report-blink border-amber-300/80 bg-[#1c1504]/95"
              : "border-white/25 bg-[#101018]/90"
          }`}
        >
          <span aria-hidden>📯</span>
          {ralliesStanding > 0 ? (
            <span
              aria-hidden="true"
              className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1 text-[11px] font-bold tabular-nums text-black"
            >
              {ralliesStanding}
            </span>
          ) : null}
        </button>
      )}
      {/* THE HELM OFFICER'S STANDING FIGURE (owner, Nov 22 2026):
          his face rides the right-column stack one band above the
          Rallies button — present on every shell surface, quiet,
          tappable. The tap opens the help window; he never opens
          anything himself. The component renders NOTHING when the
          Settings toggle (adjutantPopups) is off — gone, not muted.
          On the ground and the battle board he stands in their own
          rails (GroundView / BattleScene mount the same figure). */}
      {!groundMode && (
        <HelpGuideButton
          testid="help-guide-open"
          style={{
            position: "fixed",
            right: 16,
            zIndex: 40,
            bottom: `calc(var(--spacing-nav) + var(--dock-h, 0px) + env(safe-area-inset-bottom, 0px) + 100px + (var(--fab-size, 2.75rem) * 4)${tab === "world" ? " + 264px" : ""})`,
          }}
        />
      )}
      {/* The window layer — above nav/dock, below toasts. Mounted in the frame
          so windows outlive tab switches and route changes. */}
      <WindowHost ctx={windowCtx ?? null} />
      {/* THE HELM OFFICER STANDS (owner ruling, Nov 22 2026): the
          help-guide host — arrival ring, the one-time offer, the
          show-through, the director's standing suggestion, and the
          spoken completion reports. He never pops up to ask if you
          need help: the old AdjutantWatch (dwell / dead-tap /
          door-circling triggers) is RETIRED by this ruling. Mounted
          in the frame beside the window layer so he survives tab
          switches. His whole existence is the Settings toggle:
          adjutantPopups OFF = he does not stand in the rooms at all. */}
      <HelpGuideHost state={state} groundMode={groundMode} doorStands={tab === "colony"} />
      {/* The global 🤝 (owner 2026-10-02): always visible when alliance mates
          can use help ticks or a distress beacon is up — on every tab. */}
      {onAction && !groundMode && (
        <FloatingHelpButton state={state} token={token} onAction={onAction} />
      )}
    </div>
  );
}
