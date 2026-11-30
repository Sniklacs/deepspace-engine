// CradleSheet — the home of every control the old web header held (§1.4/§1.5).
//
// Opened by the ribbon's identity tile. It introduces NO new player-facing
// noun: its title is the colony's own name. It is also the TOUCH PATH for the
// resource tooltips (§5.5.9) — every store's hover prose is readable here as a
// plain line of text, so no resource figure is explained only on hover.
//
// Nothing is deleted and nothing is duplicated: sound, full screen, help,
// feedback, the colonies flow and log out all live here now, and the account
// flow stays the ONE flow it already was (it is the GamesPanel's Account
// section — this sheet closes first so two dialogs never stack).
import type { ReactNode } from "react";
import { useState } from "react";
import { Sheet, SheetHeader } from "../Sheet";
import { Icon } from "../icons";
import { RowButton } from "../ui/RowButton";
import { ActionButton } from "../ui/ActionButton";
import { engineHelpers } from "../../game/client-utils";
import { getRace, raceText } from "../../game/races";
import { WORLD_CONFIG_PUBLIC } from "../../game/world-config";
import { RESOURCE_TIPS, ARMORY_TIPS, tipField } from "../../game/tooltips";
import { MaterialInfoButton } from "../MaterialSheet";
import type { GameState } from "../../game/types";
import CratesBench, { type CrateVerbCall } from "./CratesBench";
import { PlayerAvatar } from "../PlayerAvatar";
import MatsStoreRow from "./MatsStoreRow";
import type { IconName } from "../icons";
import { useT } from "../i18n/I18n";
import { Bdi } from "../ui/Bdi";

function StoreRow({
  icon,
  label,
  value,
  sub,
  info,
}: {
  icon: IconName;
  label: string;
  value: number;
  /** a line, not a string: a rendered rate carries its own isolated `<Bdi>` */
  sub: ReactNode;
  /** the explanation-box door (owner 2026-10-14): the full what/for/how,
   *  one tap from the figure it explains */
  info?: ReactNode;
}) {
  return (
    <li className="flex min-h-tap items-center gap-3 rounded-xl border border-line bg-surf-3/60 px-3 py-2">
      <Icon name={icon} size={16} className="shrink-0 text-ember-soft" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold text-text-1">{label}</span>
        <span className="block text-[11px] leading-tight text-text-3">{sub}</span>
      </span>
      <b className="shrink-0 text-sm text-text-1">
        <Bdi dir="ltr" className="num">{value.toLocaleString()}</Bdi>
      </b>
      {info}
    </li>
  );
}

function CountRow({ icon, label, value }: { icon: IconName; label: string; value: ReactNode }) {
  return (
    <li className="flex min-h-tap items-center gap-3 rounded-xl border border-line bg-surf-3/40 px-3 py-2">
      <Icon name={icon} size={16} className="shrink-0 text-text-2" aria-hidden="true" />
      <span className="min-w-0 flex-1 text-[13px] text-text-1">{label}</span>
      <b className="shrink-0 text-[13px] text-text-1">{value}</b>
    </li>
  );
}

export default function CradleSheet({
  state,
  open,
  onClose,
  muted,
  isFullscreen,
  onToggleMute,
  onToggleFullscreen,
  onSettings,
  onHelp,
  onWatchPrologue,
  onFeedback,
  onGames,
  onLogout,
  onToggleTokenLock,
  onOpenLedger,
  onOpenTradingPost,
  onCrateVerb,
}: {
  state: GameState;
  open: boolean;
  onClose: () => void;
  muted: boolean;
  isFullscreen: boolean;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onSettings: () => void;
  onHelp: () => void;
  /** THE SHOP DOORS (store diagnostic, Nov 8 2026, defect 6): the
   *  Stores section below itemizes everything the player HOLDS and
   *  used to dead-end there — no door onward to either counter.
   *  These land on the sheet's two counters: the Cradle Ledger and
   *  the Trading Post. play.tsx closes this sheet and opens/walks. */
  onOpenLedger: () => void;
  onOpenTradingPost: () => void;
  /** THE CRATES BENCH door (owner 2026-11-08): one verb call for the
   *  whole bench — pack / lock / open / hack / haul / unload — fired
   *  through play.tsx's act() onto crateVerbFn. Optional so other
   *  mounts of this sheet (previews, tests) render the bench read-only
   *  in place rather than crashing on a missing door. */
  onCrateVerb?: (call: CrateVerbCall) => void;
  /** THE PROLOGUE, ON REQUEST (owner 2026-11-06): the film's second
   *  hard door — the Cradle menu row lands here; play.tsx closes this
   *  sheet and raises the replay in the tutorial store. */
  onWatchPrologue: () => void;
  onFeedback: () => void;
  onGames: () => void;
  onLogout: () => void;
  /** THE TOKEN LOCK (owner Oct 24 2026): the confirmed press in the lock row
   *  below lands here; play.tsx fires the server door. */
  onToggleTokenLock: (locked: boolean) => void;
}) {
  const t = useT();
  const tokensLocked = state.timeTokensLocked === true;
  // The lock is set and lifted DELIBERATELY (owner Oct 24 2026): the first
  // tap arms, the second — a button that says exactly what it will do —
  // confirms. No single stray press can flip it either way.
  const [lockArmed, setLockArmed] = useState(false);
  const race = getRace(state.race!);
  const r = state.resources;
  const spm = engineHelpers.suppliesPerMinute(state);
  const scientists = engineHelpers.studying(state).length;
  const scientistCap = engineHelpers.scientistCap(state);
  const teamsAway = state.expeditions.filter((e) => e.status === "out").length;
  const fieldSlots = 1 + state.deployedDomains.logistics;
  const devotion = typeof state.devotion === "number" ? state.devotion : 0;
  const streak = typeof state.devotionStreak === "number" ? state.devotionStreak : 0;

  return (
    <Sheet open={open} onClose={onClose} labelledBy="cradle-sheet-title" title={state.playerName}>
      <SheetHeader
        id="cradle-sheet-title"
        title={state.playerName}
        subtitle={`${raceText(t, race, "name", race.name)} · ${raceText(t, race, "homeRegion", race.homeRegion)} · ${WORLD_CONFIG_PUBLIC.worldName}`}
        onClose={onClose}
      />
      <div className="sheet-body space-y-4 px-4 py-3 md:px-5">
        {/* 0 · Your face (owner 2026-10-14): the player's own avatar, set in
               Settings — shown here because this sheet IS the player's
               identity surface (opened from the ribbon's identity tile). */}
        <section aria-label={t("settings.avatar", "Your face")} className="flex items-center gap-3">
          <PlayerAvatar state={state} size={48} />
          <p className="min-w-0 flex-1 text-[11px] leading-snug text-text-3">
            {t("cradleSheet.faceLine", "This is the face your hall, your war band and comms see.")}
          </p>
          <button
            type="button"
            onClick={onSettings}
            data-testid="cradle-sheet-change-avatar"
            className="flex min-h-[44px] flex-none items-center rounded-lg border border-line px-3 py-2 text-xs font-semibold text-text-1"
          >
            {t("settings.change", "Change")}
          </button>
        </section>
        {/* 1 · Stores — every figure, with the prose that used to be hover-only */}
        <section aria-labelledby="cradle-stores">
          <h3 id="cradle-stores" className="eyebrow">
            {/* NOT Bdi dir=ltr class=num (2026-09-28): the run here is a translated
                WORD, not a numeral, so forcing ltr would force a Persian heading to
                an LTR base direction — a new bug, not isolation. A prose run carries
                no num class (§13's own no-exemption rule; §13d-2b fails the other
                shape). */}
            {t("cradleSheet.stores", "Stores")} · {t("time.tokens")}
          </h3>
          {/* THE COUNTERS (Wizard Philosophy + store diagnostic defect
              6): this sheet opens from the player's own money — the
              identity tile and every resource pill land here — so the
              shops stand at the head of the holdings they spend from:
              one tap to the Ledger, one tap to the Trading Post. */}
          <div className="mt-2 space-y-1.5">
            <RowButton
              icon="ledger"
              title={t("cradleSheet.openLedger", "The Ledger — buy with Votives")}
              sub={t("cradleSheet.openLedgerSub", "Packs, specials and turret packs at the Cradle's own counter")}
              onClick={onOpenLedger}
              testid="cradle-sheet-open-ledger"
            />
            <RowButton
              icon="cart"
              title={t("cradleSheet.openMarket", "The Trading Post — the board and your rewards")}
              sub={t("cradleSheet.openMarketSub", "Player listings — and the counter where rewards are claimed")}
              onClick={onOpenTradingPost}
              testid="cradle-sheet-open-market"
            />
          </div>
          <ul className="mt-2 space-y-1.5">
            <StoreRow icon="flame" label={t("resource.embers", "Embers")} value={Math.floor(r.embers)} sub={tipField(t, "resource", "embers", "what", RESOURCE_TIPS.embers.what)} info={<MaterialInfoButton id="embers" count={Math.floor(r.embers)} className="-my-1 border-0" />} />
            <StoreRow icon="chip" label={t("resource.chipsets", "Chipsets")} value={r.chipsets} sub={tipField(t, "resource", "chipsets", "what", RESOURCE_TIPS.chipsets.what)} info={<MaterialInfoButton id="chipsets" count={r.chipsets} className="-my-1 border-0" />} />
            <StoreRow
              icon="crate"
              label={t("resource.supplies", "Supplies")}
              value={Math.floor(r.supplies)}
              sub={<><Bdi dir="ltr" className="num">{`+${spm.toFixed(1)}`}</Bdi> {t("resource.suppliesSub", "{rate} per minute while the Cradle stands", { rate: spm.toFixed(1) })}</>}
              info={<MaterialInfoButton id="supplies" count={Math.floor(r.supplies)} className="-my-1 border-0" />}
            />
            <StoreRow icon="scroll" label={t("resource.codices", "Codices")} value={state.codices} sub={tipField(t, "resource", "codices", "what", RESOURCE_TIPS.codices.what)} info={<MaterialInfoButton id="codices" count={state.codices} className="-my-1 border-0" />} />
            <StoreRow icon="spark" label={t("resource.plasma", "Plasma")} value={Math.floor(r.plasma ?? 0)} sub={tipField(t, "armory", "plasma", "what", ARMORY_TIPS.plasma.what)} info={<MaterialInfoButton id="plasma" count={Math.floor(r.plasma ?? 0)} className="-my-1 border-0" />} />
            <StoreRow icon="shield" label={t("resource.warplate", "Warplate")} value={Math.floor(r.warplate ?? 0)} sub={tipField(t, "resource", "warplate", "what", RESOURCE_TIPS.warplate.what)} info={<MaterialInfoButton id="warplate" count={Math.floor(r.warplate ?? 0)} className="-my-1 border-0" />} />
            {/* Territory materials — a STACK, not a figure (owner
                2026-10-24): the row unfolds in place into the per-race
                sub-stack, each material with its own count. */}
            <MatsStoreRow
              label={t("resource.mats", "Territory materials")}
              sub={tipField(t, "resource", "mats", "what", RESOURCE_TIPS.mats.what)}
              mats={r.mats}
              info={<MaterialInfoButton id="mats" mats={r.mats as Record<string, number>} className="-my-1 border-0" />}
            />
            <StoreRow
              icon="coin"
              label={t("resource.scrip", "Scrip")}
              value={Math.floor(state.currency.scrip)}
              sub={t("resource.scripSub", "Earned by what you do — Devotion, deeds, contribution.")}
            />
            <StoreRow
              icon="star"
              label={t("resource.votives", "Votives")}
              value={Math.floor(state.currency.votives)}
              sub={t("resource.votivesSub", "Held in the Cradle Ledger.")}
            />
            {/* TIME TOKENS (owner direction 2026-09-27) — EARNED in the daily
                Devotion, never sold, shown beside Votives as the player's own
                holdings. The figures are their own isolated runs: a numeral must
                never be reordered by the sentence around it in Persian. */}
            <StoreRow
              icon="ledger"
              label={t("time.token1m")}
              value={Math.floor(state.timeTokens?.["1m"] ?? 0)}
              sub={t("time.tokensSub")}
            />
            <StoreRow
              icon="ledger"
              label={t("time.token5m")}
              value={Math.floor(state.timeTokens?.["5m"] ?? 0)}
              sub={t("time.tokensSub")}
            />
            {/* THE TOKEN LOCK (owner ruling, Oct 24 2026) — the lock control
                lives HERE, beside the token counts it guards: "a lock on the
                minute spenders… so the player can lock them and they can't
                be spent on accident." His case was repeated accidental
                presses, so both setting and lifting take an armed confirm,
                and while locked the server refuses every spend. */}
            <li className="rounded-xl border border-line bg-surf-3/60 px-3 py-2" data-testid="token-lock-row">
              <div className="flex min-h-tap items-center gap-3">
                <Icon name="shield" size={16} className="shrink-0 text-ember-soft" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold text-text-1">{t("time.lock.rowLabel", "Speed-up lock")}</span>
                  <span className="block text-[11px] leading-tight text-text-3">
                    {tokensLocked
                      ? t("time.lock.stateLocked", "Locked — no speed-up can be spent")
                      : t("time.lock.stateUnlocked", "Unlocked — speed-ups can be spent")}
                  </span>
                </span>
                {!lockArmed ? (
                  <button
                    type="button"
                    data-testid="token-lock-toggle"
                    onClick={() => setLockArmed(true)}
                    className="min-h-11 shrink-0 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-text-1 hover:bg-white/10"
                  >
                    {tokensLocked
                      ? t("time.lock.doUnlock", "Unlock speed-ups")
                      : t("time.lock.doLock", "Lock speed-ups")}
                  </button>
                ) : (
                  <span className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="token-lock-confirm"
                      onClick={() => {
                        setLockArmed(false);
                        onToggleTokenLock(!tokensLocked);
                      }}
                      className="min-h-11 rounded-lg bg-ember px-3 py-2 text-xs font-semibold text-black hover:brightness-110"
                    >
                      {tokensLocked
                        ? t("time.lock.confirmUnlock", "Confirm — unlock them")
                        : t("time.lock.confirmLock", "Confirm — lock them")}
                    </button>
                    <button
                      type="button"
                      data-testid="token-lock-cancel"
                      onClick={() => setLockArmed(false)}
                      className="min-h-11 rounded-lg border border-line px-3 py-2 text-xs text-text-2 hover:bg-white/10"
                    >
                      {t("play.common.cancel", "Cancel")}
                    </button>
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] leading-tight text-text-3">
                {t("time.lock.explain", "While locked, no speed-up can be spent — not by a stray tap, not through comms. Unlock here when you mean to spend.")}
              </p>
            </li>
          </ul>
          {/* THE CRATES BENCH (owner 2026-11-08) — crates are holdings
              too: they sit in this Stores section, under the counters
              they were packed from. */}
          <CratesBench state={state} onCrateVerb={onCrateVerb} />
        </section>

        {/* 2 · Roster — counts only; the rosters themselves are on the home screen */}
        <section aria-labelledby="cradle-roster">
          <h3 id="cradle-roster" className="eyebrow">
            {t("cradleSheet.roster", "Roster")}
          </h3>
          <ul className="mt-2 space-y-1.5">
            <CountRow icon="flask" label={t("cradleSheet.scientists", "Scientists in study")} value={<Bdi dir="ltr" className="num">{`${scientists}/${scientistCap}`}</Bdi>} />
            <CountRow icon="march" label={t("cradleSheet.teams", "Teams in the field")} value={<Bdi dir="ltr" className="num">{`${teamsAway}/${fieldSlots}`}</Bdi>} />
            <CountRow icon="person" label={t("cradleSheet.leaders", "Leaders sworn to the Cradle")} value={<Bdi dir="ltr" className="num">{state.leaders.length}</Bdi>} />
            <CountRow
              icon="star"
              label={streak > 0 ? `${t("cradleSheet.devotion", "Devotion")} · ${t("cradle.devotionStreak", "{n}-day streak", { n: streak })}` : t("cradleSheet.devotion", "Devotion")}
              value={<Bdi dir="ltr" className="num">{devotion}</Bdi>}
            />
          </ul>
        </section>

        {/* 3 · Commands — the old header's controls, at 44/48px */}
        <section aria-labelledby="cradle-commands" className="space-y-1.5">
          <h3 id="cradle-commands" className="eyebrow">
            {t("cradleSheet.commands", "Commands")}
          </h3>
          <RowButton
            icon="gamepad"
            title={t("cradleSheet.colonies", "Your colonies")}
            sub={t("cradleSheet.coloniesSub", "Found, switch, reset or delete a colony")}
            onClick={onGames}
          />
          <RowButton
            icon="help"
            title={t("cradleSheet.help", "How to Play")}
            sub={t("cradleSheet.helpSub", "A short primer on the core loop")}
            onClick={onHelp}
          />
          <RowButton
            icon="scroll"
            title={t("prologue.watch")}
            sub={t("prologue.watchSub")}
            onClick={onWatchPrologue}
          />
          <RowButton
            icon="chat"
            title={t("cradleSheet.feedback", "Feedback")}
            sub={t("cradleSheet.feedbackSub", "Send a bug, a flow issue or a suggestion to the team")}
            onClick={onFeedback}
          />
          <RowButton
            icon="beacon"
            title={t("cradleSheet.sound", "Sound")}
            sub={
              muted
                ? t("cradleSheet.soundOff", "The Cradle is silent — tap to unmute")
                : t("cradleSheet.soundOn", "The Cradle hums — tap to mute")
            }
            chip={
              <span className="chip border border-line text-text-2">
                {muted ? t("cradleSheet.off", "off") : t("cradleSheet.on", "on")}
              </span>
            }
            onClick={onToggleMute}
          />
          <RowButton
            icon="map"
            title={t("cradleSheet.fullscreen", "Full screen")}
            sub={t("cradleSheet.fullscreenSub", "Fills your screen. Press Esc to leave.")}
            chip={
              <span className="chip border border-line text-text-2">
                {isFullscreen ? t("cradleSheet.on", "on") : t("cradleSheet.off", "off")}
              </span>
            }
            onClick={onToggleFullscreen}
          />
          <RowButton
            icon="gear"
            title={t("settings.open", "Settings")}
            sub={t("settings.openSub", "Language, text size and graphics quality")}
            onClick={onSettings}
          />
        </section>

        {/* 4 · Account — the existing destructive flow, in ONE place */}
        <section aria-labelledby="cradle-account" className="space-y-1.5 pb-2">
          <h3 id="cradle-account" className="eyebrow">
            {t("cradleSheet.account", "Account")}
          </h3>
          <RowButton
            icon="ledger"
            title={t("cradleSheet.records", "Account and colony records")}
            sub={t("cradleSheet.recordsSub", "Reset or delete a colony, or remove the whole account")}
            onClick={onGames}
          />
          <ActionButton
            label={t("cradleSheet.logout", "Log Out")}
            sub={t("cradleSheet.logoutSub", "Your colonies stay on this account and reload next login")}
            icon="logout"
            variant="destructive"
            size="sm"
            full
            onClick={onLogout}
          />
        </section>
      </div>
    </Sheet>
  );
}
