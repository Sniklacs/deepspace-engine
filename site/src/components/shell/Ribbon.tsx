// Ribbon — the sticky 56px HUD (game-ui-shell-spec §1.2).
//
// One row of game chrome where the old web header used to be:
//   identity tile (opens the Cradle sheet) → the Settings door (fixed,
//   labeled, Nov 8 2026) → the resource pills (a horizontal scroll
//   region) → the pinned cluster (Chorus alert at ≥50, the
//   Ledger storefront seam, the reports bell, the mailbox).
//
// PHONE FIT (measured Oct 22 2026, flow-check/oracle-check.mjs): the doors
// outgrew the row — at 390px the pinned cluster's natural width is 476px,
// the resource row was crushed to 0px and the Ledger/reports/mailbox
// rendered off the phone's right edge, unreachable by any tap (mailbox
// centre x≈518 in a 390px viewport). The cluster is now a scroll region
// too, on the War Room's .tabstrip-scroll pattern: it shrinks (min-w-0)
// and swipes sideways, every door still ≥44px and fully tappable, and
// the resource row keeps a floor so the pills never vanish again.
//
// Every figure comes from server state through `.num`; every control is ≥44px;
// the alert is never colour-only (it says the word "Chorus" and the number).
// This file introduces no colour of its own except `race.accent` (identity,
// passed in from races.ts — the single allowed source, §9.1 rule 4).
import { getRace, raceText } from "../../game/races";
import { WORLD_CONFIG_PUBLIC } from "../../game/world-config";
import { tipT, RESOURCE_TIPS, ARMORY_TIPS } from "../../game/tooltips";
import { Icon } from "../icons";
import { LedgerButton } from "../LedgerButton";
import LearnDoorButton from "../tutorial/LearnDoorButton";
import GameHallDoorButton from "../GameHallDoorButton";
import OracleHallDoorButton from "../OracleHallDoorButton";
import UnboundDoorButton from "../UnboundDoorButton";
import { ResourcePill } from "../ui/ResourcePill";
import { Tooltip } from "../Tooltip";
import type { GameState } from "../../game/types";
import { useT } from "../i18n/I18n";
import { Bdi } from "../ui/Bdi";
import { MailboxButton } from "../Mailbox";
import { PlayerAvatar } from "../PlayerAvatar";
import SettingsDoorButton from "./SettingsDoorButton";

export default function Ribbon({
  state,
  unread,
  busy = false,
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
}: {
  state: GameState;
  unread: number;
  busy?: boolean;
  /** opens the Cradle sheet (§1.5) — the home of every old header control */
  onIdentity: () => void;
  /** THE SETTINGS DOOR (owner, Nov 8 2026): the word "Settings",
   *  standing in the fixed zone beside the identity tile — a player
   *  must KNOW the area exists and that changing things is his to do */
  onSettings: () => void;
  onLedger: () => void;
  /** THE LEARN DOOR (owner 2026-10-17): the school's front door, pinned in
   *  the cluster so the lessons are one tap from every shelled surface */
  onLearn: () => void;
  /** THE GAME HALL DOOR (owner 2026-10-17): the Hall's front door, pinned
   *  beside Learn so the season's games, banners and Book are one tap
   *  from every shelled surface */
  onHall: () => void;
  /** THE ORACLE HALL DOOR (owner 2026-10-22): the Oracles' front door,
   *  pinned beside the Game Hall so a player can check their standing —
   *  the overall goal — one tap from every shelled surface */
  onOracle: () => void;
  /** THE UNBOUND PAGE DOOR (owner 2026-11-26): the hub in play — the six
   *  trusts and the book filling in — pinned beside the Oracle door */
  onUnbound: () => void;
  onReports: () => void;
  /** opens the mailbox sheet (owner 2026-10-03) */
  onMailbox: () => void;
  /** the pills' touch path: the Cradle sheet's Stores section (§1.5/§5.5.9) */
  onOpenStores: () => void;
  /** the alert chip's door — tap-to-fly to the Chorus heart on the globe,
   *  chorus layer forced standing (play.tsx). The chip is the attention
   *  gauge; it never promised anything but the Chorus, so the Chorus is
   *  where it lands. */
  onAlertGo: () => void;
}) {
  const t = useT();
  const race = getRace(state.race!);
  const r = state.resources;
  const alert = state.chorusAttention >= 50 || state.corruption >= 50;
  return (
    <header
      role="banner"
      data-testid="app-ribbon"
      data-busy={busy || undefined}
      data-chorus={alert ? "alert" : undefined}
      className="ribbon sticky top-0 z-40 h-ribbon border-b border-line-strong bg-surf-1/95 backdrop-blur-sm"
    >
      <div className="mx-auto flex h-full w-full max-w-6xl items-center gap-1.5 px-2 sm:gap-2 sm:px-3">
        {/* 1 · identity tile — 44×44, opens the Cradle sheet */}
        <button
          type="button"
          data-testid="ribbon-identity"
          aria-haspopup="dialog"
          aria-label={t("ribbon.identity", {
            name: state.playerName,
            race: raceText(t, race, "name", race.name),
            world: WORLD_CONFIG_PUBLIC.worldName,
          })}
          onClick={onIdentity}
          className="relative flex h-tap w-tap flex-none items-center justify-center rounded-xl border border-line bg-surf-2 text-[13px] font-bold text-text-1"
        >
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-xl"
            style={{ background: race.accent + "1a" }}
          />
          {/* the player's own face (owner 2026-10-14): photo, sigil, or the
              race-emblem default — set in Settings → Your face */}
          <span className="relative">
            <PlayerAvatar state={state} size={30} />
          </span>
          {alert ? (
            <span
              aria-hidden="true"
              className="absolute -end-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-surf-1 bg-hazard"
            />
          ) : null}
        </button>

        {/* 1.5 · THE SETTINGS DOOR (owner, Nov 8 2026): gear + the
            WORD, in the fixed zone — it never scrolls away with the
            pinned cluster, and it stands on every shelled surface, so
            the dials are one tap from wherever a player stands. The
            resource row's 7rem floor below keeps its promise still:
            the row shrinks to the floor, never to nothing. */}
        <SettingsDoorButton onClick={onSettings} />

        {/* 2 · resources — a horizontal scroll region; the 7rem floor keeps
            at least a pill and a peek on a phone (measured: the cluster's
            overflow used to crush this row to 0px wide) */}
        <div
          className="resource-row flex min-w-[7rem] flex-1 items-center gap-1.5 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:overflow-visible"
          data-testid="ribbon-stores"
        >
          <Tooltip className="flex-none" content={tipT(t, "resource", "embers", RESOURCE_TIPS.embers)}>
            <ResourcePill icon="flame" value={Math.floor(r.embers)} tone="ember" label={t("ribbon.embers")} onClick={onOpenStores} />
          </Tooltip>
          <Tooltip className="flex-none" content={tipT(t, "resource", "chipsets", RESOURCE_TIPS.chipsets)}>
            <ResourcePill icon="chip" value={r.chipsets} tone="plain" label={t("ribbon.chipsets")} onClick={onOpenStores} />
          </Tooltip>
          <Tooltip className="flex-none" content={tipT(t, "resource", "supplies", RESOURCE_TIPS.supplies)}>
            <ResourcePill icon="crate" value={Math.floor(r.supplies)} tone="ember" label={t("ribbon.supplies")} onClick={onOpenStores} />
          </Tooltip>
          <Tooltip className="flex-none" content={tipT(t, "resource", "codices", RESOURCE_TIPS.codices)}>
            <ResourcePill icon="scroll" value={state.codices} tone="plain" label={t("ribbon.codices")} onClick={onOpenStores} />
          </Tooltip>
          <Tooltip className="flex-none" content={tipT(t, "armory", "plasma", ARMORY_TIPS.plasma)}>
            <ResourcePill icon="spark" value={Math.floor(r.plasma ?? 0)} tone="ember" label={t("ribbon.plasma")} onClick={onOpenStores} />
          </Tooltip>
        </div>

        {/* 3 · the pinned cluster: alert chip, the doors, the store seam,
            reports, mailbox. On a phone the cluster is wider than the row
            left for it, so it scrolls sideways (.tabstrip-scroll, the War
            Room pattern) instead of spilling off the screen: min-w-0 lets
            it shrink into the space the resource floor leaves, and
            self-stretch gives the box the ribbon's full height so the
            unread badges riding -top-1 on reports/mailbox paint INSIDE
            the scroll box, never clipped by it. Nothing is removed or
            hidden — a swipe brings every door under the thumb. */}
        <div className="tabstrip-scroll ms-auto flex min-w-0 items-center gap-1.5 self-stretch" aria-busy={busy || undefined}>
          {alert ? (
            <button
              type="button"
              data-testid="ribbon-alert"
              aria-label={t("ribbon.chorusAlert", { pct: Math.round(state.chorusAttention) })}
              onClick={onAlertGo}
              className="flex h-tap flex-none items-center gap-1 rounded-xl border border-hazard/50 bg-hazard/10 px-2 text-[11px] font-semibold text-hazard-soft"
            >
              <Icon name="beacon" size={12} aria-hidden="true" />
              <span>
                {t("ribbon.chorus")} <Bdi dir="ltr" className="num">{`${Math.round(state.chorusAttention)}%`}</Bdi>
              </span>
            </button>
          ) : null}
          <LearnDoorButton onClick={onLearn} />
          <GameHallDoorButton onClick={onHall} />
          <OracleHallDoorButton onClick={onOracle} />
          <UnboundDoorButton onClick={onUnbound} />
          <LedgerButton
            scrip={state.currency.scrip}
            votives={state.currency.votives}
            variant="ribbon"
            onClick={onLedger}
          />
          <button
            type="button"
            data-testid="ribbon-reports"
            aria-haspopup="dialog"
            onClick={onReports}
            aria-label={
              unread > 0 ? t("ribbon.reportsNew", { n: unread }) : t("ribbon.reportsNone")
            }
            className="relative flex h-tap w-tap flex-none items-center justify-center rounded-xl border border-line bg-surf-2 text-text-2"
          >
            <Icon name="bell" size={16} aria-hidden="true" />
            {unread > 0 ? (
              <Bdi dir="ltr" className="num absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-ember px-1 text-[11px] font-bold leading-none text-black">
                {unread}
              </Bdi>
            ) : null}
          </button>
          <MailboxButton state={state} onOpen={onMailbox} />
        </div>
      </div>
    </header>
  );
}
