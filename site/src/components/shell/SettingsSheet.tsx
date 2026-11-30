// SettingsSheet.tsx — the one place a player changes the language after first
// run, plus the honest device settings (L6/L9).
//
// L6 is why there is no "resolution" control here: the browser owns the pixels,
// so what this sheet can honestly offer is real sizing and graphics quality
// (the CSS behind them lives in styles/app.css). Interface text size was one
// of those offers as a Normal/Large/Larger preset until the fold-in (owner,
// Nov 10 2026): it is the HUD text dial in Display now — one numeric control.
// L9 is why all three are device-shaped: they are read from, and written to, the
// device record only — nothing about them follows an account.
import { useEffect, useState } from "react";
import { Sheet, SheetHeader } from "../Sheet";
import { SegmentedControl } from "../SegmentedControl";
import { LanguageRows } from "../i18n/LanguagePicker";
import AvatarSettings from "./AvatarSettings";
import type { GameState } from "../../game/types";
import InstallAffordance from "./InstallAffordance";
import StorageNote from "./StorageNote";
import TranslatorNote from "./TranslatorNote";
import WindowLookNote from "./WindowLookNote";
import { BUILD_SHA } from "../../game/build-info";
import { KEYMAP_READ } from "../../game/keyboard";
import {
  HUD_SCALE_MAX,
  HUD_SCALE_MIN,
  HUD_TEXT_MAX,
  HUD_TEXT_MIN,
  RADAR_SCALE_MAX,
  RADAR_SCALE_MIN,
  langMeta,
  setDeviceAimFriction,
  setDeviceAutoFire,
  setDeviceAdjutantPopups,
  setDeviceAutoRun,
  setDeviceBurstAlerts,
  setDeviceChatChime,
  setDeviceFineAimSens,
  setDeviceFireSteer,
  setDeviceGroundEngine,
  setDeviceHudScale,
  setDeviceHudText,
  setDeviceRadarScale,
  setDeviceInvertY,
  setDeviceLang,
  setDeviceLookSens,
  setDevicePrologueAutoplay,
  setDeviceRailHome,
  setDeviceRotSens,
  setDeviceStickColor,
  setDeviceStickHome,
  setDeviceStickOpacity,
  setDeviceStickSize,
} from "../../game/i18n";
import { STICK_COLORS, STICK_COLOR_KEYS } from "../../game/ground/ground-stick";
import { requestPrologueReplay } from "../../game/tutorial/ui-store";
import {
  getGraphicsMode,
  setGraphicsMode,
  subscribeGraphicsMode,
  type GraphicsMode,
} from "../../game/graphics-quality";
import {
  notificationState,
  pushOptedOut,
  requestNotificationPermission,
  showGameNotification,
  subscribeNotificationState,
  subscribePush,
  unsubscribePush,
  type NotificationState,
} from "../../game/pwa/notifications";
import { useDeviceSettings, useT } from "../i18n/I18n";

/**
 * THE TYPE-IN BOX (owner, Nov 10 2026 — his Nov 6 original ask, "a
 * box could go by 6.5 or 4.2 or whatever", restated: "Can I just
 * have the decimal range that I can type in myself, please?").
 * Every size dial carries one beside its slider: the player types
 * the decimal himself, slider and box stay in sync both ways, a
 * finished value inside the range applies live as he types, and
 * leaving the box (or Enter) clamps honestly to the dial's range.
 * An empty or invalid box falls back to the dial's current value —
 * it can never break the sheet or mint an unusable size (the device
 * setters clamp again at the record).
 */
function DialNumberField({
  value,
  min,
  max,
  testid,
  ariaLabel,
  onCommit,
}: {
  value: number;
  min: number;
  max: number;
  testid: string;
  ariaLabel: string;
  onCommit: (v: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value.toFixed(2);
  const settle = () => {
    if (draft === null) return;
    const n = Number(draft);
    if (Number.isFinite(n) && draft.trim() !== "") onCommit(n);
    setDraft(null);
  };
  return (
    <span className="flex items-center gap-1 text-text-3">
      <span aria-hidden="true">×</span>
      <input
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={0.05}
        value={shown}
        data-testid={testid}
        aria-label={ariaLabel}
        onFocus={() => setDraft(value.toFixed(2))}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          const n = Number(raw);
          // Live as he types — but only a complete, in-range number
          // moves the dial; a half-typed "0." never clamps him early.
          if (raw.trim() !== "" && Number.isFinite(n) && n >= min && n <= max) onCommit(n);
        }}
        onBlur={settle}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            settle();
            (e.target as HTMLInputElement).blur();
          }
        }}
        className="min-h-[44px] w-20 rounded-lg border border-line bg-surf-3 px-2 text-right text-[13px] tabular-nums text-zinc-100"
      />
    </span>
  );
}

export default function SettingsSheet({
  open,
  onClose,
  player,
  muted,
  onToggleMute,
}: {
  open: boolean;
  onClose: () => void;
  /**
   * The player's own record, when a colony is loaded (owner 2026-10-14):
   * unlike the device settings below, the AVATAR follows the account — it
   * is written to the player's save on the server. Absent (no colony yet),
   * the section simply doesn't render.
   */
  player?: { state: GameState; token: string; onApplied: (s: GameState) => void } | null;
  /**
   * The shell's mute — the owner's sound doctrine gives ONE switch that
   * governs SFX + voice, and it must be findable where a player looks for
   * it: here in Settings, beside the Cradle sheet's Sound row (same state,
   * same toggle, two doors). Absent (a mount without the shell), the
   * section simply doesn't render.
   */
  muted?: boolean;
  onToggleMute?: () => void;
}) {
  const t = useT();
  const s = useDeviceSettings();
  const meta = langMeta(s.lang);
  // The graphics ladder is its own device record (game/graphics-quality),
  // subscribed here so a change elsewhere in the session re-renders this row.
  const [gfxMode, setGfxMode] = useState<GraphicsMode>(() => getGraphicsMode());
  useEffect(() => subscribeGraphicsMode(() => setGfxMode(getGraphicsMode())), []);
  // The notification permission is the browser's record, not this sheet's:
  // read it live and re-read it whenever the module announces a change
  // (an answered ask, a focus after a trip to the browser's settings).
  const [notifState, setNotifState] = useState<NotificationState>(() => notificationState());
  useEffect(
    () => subscribeNotificationState(() => setNotifState(notificationState())),
    [],
  );
  const askNotifications = async () => {
    const after = await requestNotificationPermission();
    setNotifState(after);
    if (after === "granted") {
      // The opt-in proves itself: one call-out, exactly like a landing's.
      void showGameNotification(
        t("notif.onTitle", "Notifications on"),
        t("notif.onBody", "Landings call out like this."),
      );
      // And the closed-game door: register this device for real push.
      if (player?.token) {
        const r = await subscribePush(player.token);
        setPushOff(r === "off");
      }
    }
  };
  // PHONE PUSH OFF SWITCH (strike notifications, Nov 24 2026): the
  // browser's permission can only be revoked in the browser's own
  // settings, but THIS is the game's switch — it unbinds the device
  // from the server's sender and records the opt-out the visit sync
  // honors. Turning it back on is the button that replaces it.
  const [pushOff, setPushOff] = useState<boolean>(() => pushOptedOut());
  const turnOffPush = async () => {
    if (!player?.token) return;
    await unsubscribePush(player.token);
    setPushOff(true);
  };
  const turnOnPush = async () => {
    if (!player?.token) return;
    const r = await subscribePush(player.token);
    setPushOff(r === "off");
  };

  return (
    <Sheet open={open} onClose={onClose} labelledBy="settings-title" title={t("settings.title")}>
      <SheetHeader
        id="settings-title"
        title={t("settings.title")}
        subtitle={`${meta.endonym} · ${meta.english}`}
        onClose={onClose}
      />
      <div className="sheet-body space-y-4 px-4 py-3 md:px-5">
        {/* 0 · Your face — the player's own avatar (owner 2026-10-14). It is
               the one ACCOUNT-shaped thing on this sheet: it follows the
               colony record, not the device, and says so in its own copy. */}
        {player && (
          <AvatarSettings state={player.state} token={player.token} onApplied={player.onApplied} />
        )}
        {/* 1 · Language — the same list as first run, one tap and it is live */}
        <section aria-labelledby="settings-language">
          <h3 id="settings-language" className="eyebrow">
            {t("settings.language")}
          </h3>
          <p className="mt-1 text-[11px] leading-snug text-text-3">{t("settings.languageSub")}</p>
          <div className="mt-2" data-testid="settings-language-list">
            <LanguageRows
              value={s.lang}
              onPick={(code) => setDeviceLang(code)}
              testidPrefix="settings-lang"
              frameLang={s.lang}
            />
          </div>
        </section>

        {/* 2 · DISPLAY — how it looks (owner, Nov 6 2026: the dials
               live in their own section, not in one long pile). The
               sizing system answers to these numbers ON EVERY
               SURFACE (widened, owner Nov 10 2026): the game's diet
               pass sets the first-run defaults, and from then on THE
               DIAL WINS — live, on the device record. Text size, HUD
               scale, window opacity + tint all live here. */}
        <section aria-labelledby="settings-display" className="space-y-1.5">
          <h3 id="settings-display" className="eyebrow">
            {t("settings.display", "Display")}
          </h3>
          <p className="text-[11px] leading-snug text-text-3">
            {t(
              "settings.displaySub",
              "Sizing for every screen on this device — the shell, the Cradle, the pages, the ground. Your numbers win over the game's defaults, and they stay yours.",
            )}
          </p>
          {/* The Interface-text-size preset control stood here until
              the fold-in (owner, Nov 10 2026 — "Fold it into the dials
              too"): text size is the HUD text dial below, one control,
              a plain number — no Normal/Large/Larger presets. A stored
              preset migrates into the dial at read (device.ts). */}
          <div className="block pt-1">
            <span className="flex items-center justify-between text-[12px] font-semibold text-zinc-200">
              <span>{t("settings.hudScale", "HUD scale")}</span>
              <DialNumberField
                value={s.hudScale}
                min={HUD_SCALE_MIN}
                max={HUD_SCALE_MAX}
                testid="settings-hud-scale-input"
                ariaLabel={t("settings.hudScale", "HUD scale")}
                onCommit={setDeviceHudScale}
              />
            </span>
            <input
              type="range"
              min={HUD_SCALE_MIN}
              max={HUD_SCALE_MAX}
              step={0.05}
              value={s.hudScale}
              data-testid="settings-hud-scale"
              aria-label={t("settings.hudScale", "HUD scale")}
              onChange={(e) => setDeviceHudScale(Number(e.target.value))}
              className="min-h-[44px] w-full accent-amber-400"
            />
            <span className="text-[11px] leading-snug text-text-3">
              {t("settings.hudScaleSub", "Every box, plate and button — the shell, the Cradle, the pages and the ground — bigger or smaller, down to ×0.20. Type the number or slide it — the number is yours.")}
            </span>
          </div>
          <div className="block">
            <span className="flex items-center justify-between text-[12px] font-semibold text-zinc-200">
              <span>{t("settings.hudText", "HUD text size")}</span>
              <DialNumberField
                value={s.hudText}
                min={HUD_TEXT_MIN}
                max={HUD_TEXT_MAX}
                testid="settings-hud-text-input"
                ariaLabel={t("settings.hudText", "HUD text size")}
                onCommit={setDeviceHudText}
              />
            </span>
            <input
              type="range"
              min={HUD_TEXT_MIN}
              max={HUD_TEXT_MAX}
              step={0.05}
              value={s.hudText}
              data-testid="settings-hud-text"
              aria-label={t("settings.hudText", "HUD text size")}
              onChange={(e) => setDeviceHudText(Number(e.target.value))}
              className="min-h-[44px] w-full accent-amber-400"
            />
            <span className="text-[11px] leading-snug text-text-3">
              {t("settings.hudTextSub", "The words on every screen, independent of the boxes they ride in — down to ×0.20 if you want them small.")}
            </span>
          </div>
          {/* THE RADAR'S OWN SIZE (owner, Nov 15 2026 — "Make the
              radar sizable by itself"): its own number, beside the
              dials it used to ride on. The corner handle on the
              glass itself writes this same value — two doors, one
              number. */}
          <div className="block">
            <span className="flex items-center justify-between text-[12px] font-semibold text-zinc-200">
              <span>{t("settings.radarScale", "Radar size")}</span>
              <DialNumberField
                value={s.radarScale}
                min={RADAR_SCALE_MIN}
                max={RADAR_SCALE_MAX}
                testid="settings-radar-scale-input"
                ariaLabel={t("settings.radarScale", "Radar size")}
                onCommit={setDeviceRadarScale}
              />
            </span>
            <input
              type="range"
              min={RADAR_SCALE_MIN}
              max={RADAR_SCALE_MAX}
              step={0.05}
              value={s.radarScale}
              data-testid="settings-radar-scale"
              aria-label={t("settings.radarScale", "Radar size")}
              onChange={(e) => setDeviceRadarScale(Number(e.target.value))}
              className="min-h-[44px] w-full accent-amber-400"
            />
            <span className="text-[11px] leading-snug text-text-3">
              {t("settings.radarScaleSub", "The radar alone — the ground disc and the cockpit scope — bigger or smaller without touching any other size. You can also drag the corner of the radar itself, right where you stand.")}
            </span>
          </div>
          {/* Window look — the EVE-style boxes' opacity + tint
              (Hans 2026-10-02), moved into Display: it is a look,
              and this is where looks live now. */}
          <h4 className="eyebrow pt-1">{t("windows.title", "Window look")}</h4>
          <WindowLookNote />
        </section>

        {/* 3 · Graphics — the seamless-world ladder (spec §9): Cinematic is
               full fidelity; Balanced / Performance scale the effects down;
               Auto steps down on its own on sustained low frame rate and can
               be overridden anytime. Replaces the old Full/Reduced switch —
               Performance still gets the honest CSS weight rule (the module
               syncs html[data-quality]) behind the same ladder. */}
        <section aria-labelledby="settings-graphics" className="space-y-1.5">
          <h3 id="settings-graphics" className="eyebrow">
            {t("settings.graphicsLadder", "Graphics")}
          </h3>
          <p className="text-[11px] leading-snug text-text-3">
            {t(
              "settings.graphicsLadderSub",
              "Cinematic is full detail. Auto steps down on its own if the frame rate struggles.",
            )}
          </p>
          <div data-testid="settings-graphics-ladder">
            <SegmentedControl
              size="tap"
              ariaLabel={t("settings.graphicsLadder", "Graphics")}
              value={gfxMode}
              onChange={(id) => setGraphicsMode(id as GraphicsMode)}
              options={[
                { id: "cinematic", label: t("settings.gfxCinematic", "Cinematic") },
                { id: "balanced", label: t("settings.gfxBalanced", "Balanced") },
                { id: "performance", label: t("settings.gfxPerformance", "Performance") },
                { id: "auto", label: t("settings.gfxAuto", "Auto") },
              ]}
            />
          </div>
          {/* THE GROUND ENGINE (owner, Nov 20 2026 — a headline
              switch, findable without hunting, in his own framing):
              the New engine is the default — nobody flips a switch
              to GET the better graphics. This row is the player's
              own override for a phone the new engine doesn't suit,
              and the game remembers his pick on this device. If a
              phone can't run the new engine at all, the ground
              lands on Classic by itself — this row only ever holds
              the word he chose. */}
          <div data-testid="settings-engine" className="pt-1">
            <span className="text-[12px] font-semibold text-zinc-200">
              {t("settings.engine", "Ground engine")}
            </span>
            <div className="mt-1.5">
              <SegmentedControl
                size="tap"
                ariaLabel={t("settings.engine", "Ground engine")}
                value={s.groundEngine}
                onChange={(id) => setDeviceGroundEngine(id === "classic" ? "classic" : "new")}
                options={[
                  { id: "new", label: t("settings.engineNew", "New engine") },
                  { id: "classic", label: t("settings.engineClassic", "Classic engine") },
                ]}
              />
            </div>
            <p className="mt-1 text-[11px] leading-snug text-text-3">
              {t(
                "settings.engineSub",
                "The New engine draws the ground with your phone's graphics chip — sharper skins, smoother play. If the picture stutters or looks wrong on your phone, try Classic. The game remembers your pick on this device.",
              )}
            </p>
          </div>
          <p className="text-[11px] leading-snug text-text-3">{t("settings.deviceNote")}</p>
        </section>

        {/* 3.6 · Keys — THE KEYBOARD MAP (Hans, Nov 21 2026): the map
               readable in the game's own house, for the laptop and
               desktop players now arriving. One line per key, plain
               words; the key names are key names in every language —
               only the words beside them translate. KEYMAP_READ
               (game/keyboard.ts) is the single source. */}
        <section aria-labelledby="settings-keys" className="space-y-1.5">
          <h3 id="settings-keys" className="eyebrow">
            {t("settings.keys", "Keys")}
          </h3>
          <p className="text-[11px] leading-snug text-text-3">
            {t(
              "settings.keysSub",
              "On a laptop or desktop, the whole game answers the keyboard. Every key does what its button does.",
            )}
          </p>
          <ul data-testid="settings-keys-list" className="divide-y divide-white/5">
            {KEYMAP_READ.map((row) => (
              <li key={row.labelKey} className="flex items-baseline gap-3 py-1">
                <span className="min-w-[92px] shrink-0 rounded border border-white/20 bg-white/5 px-1.5 py-0.5 text-center font-mono text-[11px] font-bold text-zinc-100">
                  {row.keys}
                </span>
                <span className="text-[12px] leading-snug text-zinc-300">{t(row.labelKey, row.fallback)}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* 3.5 · Sound — the mute itself (owner sound doctrine: one switch
               governs SFX + voice). Wired to the same shell state as the
               Cradle sheet's Sound row; the choice persists on the device
               (game/sound.ts) across reloads. */}
        {onToggleMute && (
          <section aria-labelledby="settings-sound" className="space-y-1.5">
            <h3 id="settings-sound" className="eyebrow">
              {t("settings.sound", "Sound")}
            </h3>
            <p className="text-[11px] leading-snug text-text-3">
              {t(
                "settings.soundSub",
                "One switch governs every game sound — effects and voices alike.",
              )}
            </p>
            <div data-testid="settings-sound">
              <SegmentedControl
              size="tap"
                ariaLabel={t("settings.sound", "Sound")}
                value={muted ? "off" : "on"}
                onChange={(id) => {
                  if ((id === "off") !== !!muted) onToggleMute();
                }}
                options={[
                  { id: "on", label: t("settings.on", "On") },
                  { id: "off", label: t("settings.off", "Off") },
                ]}
              />
            </div>
          </section>
        )}

        {/* 3.6 · The Prologue — the story film's hard button and its
               auto-play switch, side by side (owner 2026-11-06: "I wanna
               hard button… and you can put that in the setting with the
               toggle on off"). The button plays the film NOW, whatever
               the seen flag or the toggle says; the toggle governs only
               whether the door serves it unasked. The choice lives on
               the device record, beside the rest of this sheet. */}
        <section aria-labelledby="settings-prologue" className="space-y-1.5">
          <h3 id="settings-prologue" className="eyebrow">
            {t("settings.prologue")}
          </h3>
          <p className="text-[11px] leading-snug text-text-3">{t("settings.prologueSub")}</p>
          <button
            type="button"
            data-testid="settings-watch-prologue"
            onClick={() => {
              onClose();
              requestPrologueReplay();
            }}
            className="min-h-[44px] rounded-lg border border-amber-300/50 bg-amber-950/60 px-3 text-[12px] font-bold text-amber-100 active:scale-[0.97]"
          >
            {t("prologue.watch")}
          </button>
          <div data-testid="settings-prologue-autoplay">
            <span className="text-[12px] font-semibold text-zinc-200">
              {t("settings.prologueAutoplay")}
            </span>
            <div className="mt-1.5">
              <SegmentedControl
                size="tap"
                ariaLabel={t("settings.prologueAutoplay")}
                value={s.prologueAutoplay ? "on" : "off"}
                onChange={(id) => setDevicePrologueAutoplay(id === "on")}
                options={[
                  { id: "on", label: t("settings.on", "On") },
                  { id: "off", label: t("settings.off", "Off") },
                ]}
              />
            </div>
            <p className="mt-1 text-[11px] leading-snug text-text-3">
              {t("settings.prologueAutoplaySub")}
            </p>
          </div>
        </section>

        {/* 3b · YOUR HELM OFFICER (owner, Nov 13 2026; RE-POINTED
            Nov 22 2026): the switch is HIM, whole. ON — he stands in
            every room, quiet and tappable: tap his face for help, he
            speaks the news when work finishes, and he keeps your
            course. OFF — he does not stand in the rooms at all:
            gone, not muted. The device record's adjutantPopups,
            default ON. The pop-ups this switch once promised are
            dead outright (Nov 22 ruling) — no setting brings them
            back. */}
        <section aria-labelledby="settings-adjutant" className="space-y-1.5">
          <h3 id="settings-adjutant" className="eyebrow">
            {t("settings.adjutant", "Your helm officer")}
          </h3>
          <p className="text-[11px] leading-snug text-text-3">
            {t("settings.adjutantSub", "He stands in every room and knows the game cold. Tap his face when you can't find something — he takes you straight to it. He speaks when work finishes, and he always knows your next step.")}
          </p>
          <div data-testid="settings-adjutant-popups">
            <span className="text-[12px] font-semibold text-zinc-200">
              {t("settings.adjutantPopups", "Helm officer in the rooms")}
            </span>
            <div className="mt-1.5">
              <SegmentedControl
                size="tap"
                ariaLabel={t("settings.adjutantPopups", "Helm officer in the rooms")}
                value={s.adjutantPopups ? "on" : "off"}
                onChange={(id) => setDeviceAdjutantPopups(id === "on")}
                options={[
                  { id: "on", label: t("settings.on", "On") },
                  { id: "off", label: t("settings.off", "Off") },
                ]}
              />
            </div>
            <p className="mt-1 text-[11px] leading-snug text-text-3">
              {t("settings.adjutantPopupsSub", "On: he stands in every room — quiet, tappable, speaking the news and keeping your course. Off: he does not stand in the rooms at all. He never pops up to ask if you need help, either way.")}
            </p>
          </div>
        </section>

        {/* 4 · Chat chime — a sound when a new message lands (owner 2026-10-01) */}
        <section aria-labelledby="settings-chime" className="space-y-1.5">
          <h3 id="settings-chime" className="eyebrow">
            {t("settings.chatChime", "Chat chime")}
          </h3>
          <p className="text-[11px] leading-snug text-text-3">
            {t("settings.chatChimeSub", "Play a sound when a new chat message arrives.")}
          </p>
          <div data-testid="settings-chime">
            <SegmentedControl
              size="tap"
              ariaLabel={t("settings.chatChime", "Chat chime")}
              value={s.chatChime ? "on" : "off"}
              onChange={(id) => setDeviceChatChime(id === "on")}
              options={[
                { id: "on", label: t("settings.on", "On") },
                { id: "off", label: t("settings.off", "Off") },
              ]}
            />
          </div>
        </section>

        {/* 4.25 · Burst alerts — the burst's cues and its flashing low-tank
               warning (owner 2026-10-27). Off silences the alerts; the burst
               itself and the stamina gauge are untouched. */}
        <section aria-labelledby="settings-burst-alerts" className="space-y-1.5">
          <h3 id="settings-burst-alerts" className="eyebrow">
            {t("settings.burstAlerts", "Burst alerts")}
          </h3>
          <p className="text-[11px] leading-snug text-text-3">
            {t(
              "settings.burstAlertsSub",
              "Sounds and the flashing low-tank warning while a hero burns his burst.",
            )}
          </p>
          <div data-testid="settings-burst-alerts">
            <SegmentedControl
              size="tap"
              ariaLabel={t("settings.burstAlerts", "Burst alerts")}
              value={s.burstAlerts ? "on" : "off"}
              onChange={(id) => setDeviceBurstAlerts(id === "on")}
              options={[
                { id: "on", label: t("settings.on", "On") },
                { id: "off", label: t("settings.off", "Off") },
              ]}
            />
          </div>
        </section>

        {/* 4.3 · GAME CONTROLS — how it plays (owner, Nov 6 2026:
               sensitivity, rotation, aim, and the whole breakdown in
               one home). The ground look and trigger, per device
               (owner's CoD-ease bar, Nov 2 2026; the ground-controls
               audit's Slice 5). Every value lives on the device record
               and takes effect on the ground immediately — no account,
               no server, nothing follows the player to another device. */}
        <section aria-labelledby="settings-controls" className="space-y-1.5">
          <h3 id="settings-controls" className="eyebrow">
            {t("settings.gameControls", "Game controls")}
          </h3>
          <p className="text-[11px] leading-snug text-text-3">
            {t(
              "settings.controlsSub",
              "How the hero's eyes and trigger answer your hands on the ground. Fast drags already turn harder — these tune the feel.",
            )}
          </p>
          <div className="space-y-3 pt-1">
            <label className="block" data-testid="settings-look-sens">
              <span className="flex items-baseline justify-between text-[12px] font-semibold text-zinc-200">
                <span>{t("settings.lookSens", "Look sensitivity")}</span>
                <span className="text-text-3">×{s.lookSens.toFixed(2)}</span>
              </span>
              <input
                type="range"
                min={0.3}
                max={3}
                step={0.05}
                value={s.lookSens}
                aria-label={t("settings.lookSens", "Look sensitivity")}
                onChange={(e) => setDeviceLookSens(Number(e.target.value))}
                className="min-h-[44px] w-full accent-amber-400"
              />
            </label>
            <label className="block" data-testid="settings-rot-sens">
              <span className="flex items-baseline justify-between text-[12px] font-semibold text-zinc-200">
                <span>{t("settings.rotSens", "Camera rotation speed")}</span>
                <span className="text-text-3">×{s.rotSens.toFixed(2)}</span>
              </span>
              <input
                type="range"
                min={0.3}
                max={3}
                step={0.05}
                value={s.rotSens}
                aria-label={t("settings.rotSens", "Camera rotation speed")}
                onChange={(e) => setDeviceRotSens(Number(e.target.value))}
                className="min-h-[44px] w-full accent-amber-400"
              />
              <span className="text-[11px] leading-snug text-text-3">
                {t("settings.rotSensSub", "How fast the view turns left and right — the yaw alone, priced separately from the look's overall pace.")}
              </span>
            </label>
            <label className="block" data-testid="settings-fine-aim-sens">
              <span className="flex items-baseline justify-between text-[12px] font-semibold text-zinc-200">
                <span>{t("settings.fineAimSens", "Fine-aim sensitivity")}</span>
                <span className="text-text-3">×{s.fineAimSens.toFixed(2)}</span>
              </span>
              <input
                type="range"
                min={0.3}
                max={1.5}
                step={0.05}
                value={s.fineAimSens}
                aria-label={t("settings.fineAimSens", "Fine-aim sensitivity")}
                onChange={(e) => setDeviceFineAimSens(Number(e.target.value))}
                className="min-h-[44px] w-full accent-amber-400"
              />
              <span className="text-[11px] leading-snug text-text-3">
                {t("settings.fineAimSensSub", "The pace your firing thumb steers the aim while the fire button is held.")}
              </span>
            </label>
            <div data-testid="settings-invert-y">
              <SegmentedControl
                size="tap"
                ariaLabel={t("settings.invertY", "Invert Y")}
                value={s.invertY ? "on" : "off"}
                onChange={(id) => setDeviceInvertY(id === "on")}
                options={[
                  { id: "off", label: t("settings.invertY", "Invert Y") + " · " + t("settings.off", "Off") },
                  { id: "on", label: t("settings.invertY", "Invert Y") + " · " + t("settings.on", "On") },
                ]}
              />
            </div>
            <div data-testid="settings-fire-steer">
              <SegmentedControl
                size="tap"
                ariaLabel={t("settings.fireSteer", "Fire button steers aim")}
                value={s.fireSteer ? "on" : "off"}
                onChange={(id) => setDeviceFireSteer(id === "on")}
                options={[
                  { id: "on", label: t("settings.fireSteer", "Fire button steers aim") + " · " + t("settings.on", "On") },
                  { id: "off", label: t("settings.fireSteer", "Fire button steers aim") + " · " + t("settings.off", "Off") },
                ]}
              />
            </div>
            <div data-testid="settings-aim-friction">
              <SegmentedControl
                size="tap"
                ariaLabel={t("settings.aimFriction", "Aim friction")}
                value={s.aimFriction ? "on" : "off"}
                onChange={(id) => setDeviceAimFriction(id === "on")}
                options={[
                  { id: "on", label: t("settings.aimFriction", "Aim friction") + " · " + t("settings.on", "On") },
                  { id: "off", label: t("settings.aimFriction", "Aim friction") + " · " + t("settings.off", "Off") },
                ]}
              />
              <p className="mt-1 text-[11px] leading-snug text-text-3">
                {t("settings.aimFrictionSub", "The look slows as your aim crosses an enemy, so a far target can be settled on. It never pulls your aim.")}
              </p>
            </div>
            {/* AUTO FIRE + AUTO RUN (owner's ruling, Nov 2 2026): two
                of his instruments, in the same home as the rest. Fire
                latches on a tap until the next tap; run rides the
                burst latch hands-free until he eases off. */}
            <div data-testid="settings-auto-fire">
              <SegmentedControl
                size="tap"
                ariaLabel={t("settings.autoFire", "Auto fire")}
                value={s.autoFire ? "on" : "off"}
                onChange={(id) => setDeviceAutoFire(id === "on")}
                options={[
                  { id: "on", label: t("settings.autoFire", "Auto fire") + " · " + t("settings.on", "On") },
                  { id: "off", label: t("settings.autoFire", "Auto fire") + " · " + t("settings.off", "Off") },
                ]}
              />
              <p className="mt-1 text-[11px] leading-snug text-text-3">
                {t("settings.autoFireSub", "Tap Fire once and the gun keeps firing until you tap it again. No holding anything down to shoot.")}
              </p>
            </div>
            <div data-testid="settings-auto-run">
              <SegmentedControl
                size="tap"
                ariaLabel={t("settings.autoRun", "Auto run")}
                value={s.autoRun ? "on" : "off"}
                onChange={(id) => setDeviceAutoRun(id === "on")}
                options={[
                  { id: "on", label: t("settings.autoRun", "Auto run") + " · " + t("settings.on", "On") },
                  { id: "off", label: t("settings.autoRun", "Auto run") + " · " + t("settings.off", "Off") },
                ]}
              />
              <p className="mt-1 text-[11px] leading-snug text-text-3">
                {t("settings.autoRunSub", "With burst latched, let go of the stick and the run carries itself — steer with your aim. Swipe down to ease off and stop.")}
              </p>
            </div>
            {/* THE VISIBLE STICK (owner's ruling, Nov 2 2026): the
                movement stick is HIS instrument — size, opacity and
                color here; its POSITION is set on the ground itself
                (hold it still to pick it up), with the reset here for
                the way back. */}
            <div className="space-y-3 border-t border-white/10 pt-3" data-testid="settings-stick">
              <h4 className="text-[12px] font-semibold text-zinc-200">{t("settings.stick", "Movement stick")}</h4>
              <label className="block" data-testid="settings-stick-size">
                <span className="flex items-baseline justify-between text-[12px] font-semibold text-zinc-200">
                  <span>{t("settings.stickSize", "Stick size")}</span>
                  <span className="text-text-3">×{s.stickSize.toFixed(2)}</span>
                </span>
                <input
                  type="range"
                  min={0.7}
                  max={1.6}
                  step={0.05}
                  value={s.stickSize}
                  aria-label={t("settings.stickSize", "Stick size")}
                  onChange={(e) => setDeviceStickSize(Number(e.target.value))}
                  className="min-h-[44px] w-full accent-amber-400"
                />
              </label>
              <label className="block" data-testid="settings-stick-opacity">
                <span className="flex items-baseline justify-between text-[12px] font-semibold text-zinc-200">
                  <span>{t("settings.stickOpacity", "Stick opacity")}</span>
                  <span className="text-text-3">{Math.round(s.stickOpacity * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0.35}
                  max={1}
                  step={0.05}
                  value={s.stickOpacity}
                  aria-label={t("settings.stickOpacity", "Stick opacity")}
                  onChange={(e) => setDeviceStickOpacity(Number(e.target.value))}
                  className="min-h-[44px] w-full accent-amber-400"
                />
              </label>
              <div data-testid="settings-stick-color">
                <span className="text-[12px] font-semibold text-zinc-200">{t("settings.stickColor", "Stick color")}</span>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {STICK_COLOR_KEYS.map((key) => {
                    const c = STICK_COLORS[key];
                    const active = s.stickColor === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        data-testid={`settings-stick-color-${key}`}
                        aria-label={t(`settings.stickColor.${key}`, key)}
                        aria-pressed={active}
                        onClick={() => setDeviceStickColor(key)}
                        className={`h-11 w-11 rounded-full ${active ? "ring-2 ring-white ring-offset-2 ring-offset-black" : "ring-1 ring-white/30"}`}
                        style={{
                          background: `radial-gradient(circle at 35% 30%, ${c.knobHi} 0%, ${c.knobLo} 78%)`,
                          border: `2px solid ${c.ring}`,
                          boxShadow: `0 0 12px ${c.glow}`,
                        }}
                      />
                    );
                  })}
                </div>
              </div>
              <p className="text-[11px] leading-snug text-text-3">
                {t("settings.stickMoveSub", "On the ground, hold the stick still for a moment to pick it up — drag it where you want it, let go, and it stays there.")}
              </p>
              <button
                type="button"
                data-testid="settings-stick-reset"
                onClick={() => setDeviceStickHome(null)}
                className="min-h-[44px] rounded-lg border border-white/20 bg-black/50 px-3 text-[12px] font-bold text-zinc-200 active:scale-[0.97]"
              >
                {t("settings.stickReset", "Put the stick back at its starting spot")}
              </button>
              <p className="text-[11px] leading-snug text-text-3">
                {t("settings.railMoveSub", "The side rail (Comms / Command / Radar / Build / Optics) moves too: drag it by its ⠿ grip on the ground and it stays where you put it.")}
              </p>
              <button
                type="button"
                data-testid="settings-rail-reset"
                onClick={() => setDeviceRailHome(null)}
                className="min-h-[44px] rounded-lg border border-white/20 bg-black/50 px-3 text-[12px] font-bold text-zinc-200 active:scale-[0.97]"
              >
                {t("settings.railReset", "Put the side rail back at the right edge")}
              </button>
            </div>
            {/* THE FULL CONTROL LIST (owner's key-map ruling, Nov 2
                2026): the desktop map STAYS the game's deliberate one —
                so it is LISTED here, touch and keys together, where a
                player looks for it. Read-only truth, not a remapper. */}
            <div data-testid="settings-control-list" className="space-y-1 pt-1">
              <h4 className="text-[12px] font-semibold text-zinc-200">{t("settings.controlList", "On the ground")}</h4>
              {[
                ["settings.ctlMove", "Move — left thumb stick (push farther to go faster; flick up bursts, the rim held bursts)"],
                ["settings.ctlLook", "Look — drag the right side; your firing thumb steers while you hold Fire"],
                ["settings.ctlPosture", "Stances — the left-edge stack: lean, kneel, jump, prone"],
                ["settings.ctlKeysMove", "Keys — W A S D / arrows move, mouse aims (click the ground to lock the mouse)"],
                ["settings.ctlKeysFire", "Space fires · J jumps · X kneels · Z prone · Q / E lean · C camera · Shift tap bursts"],
                ["settings.ctlShip", "In the command ship — the stick flies her like a jet: pull back (S / stick down) climbs, push forward (W / stick up) dives, left and right bank her into the turn. R / F run the throttle up and down; on touch the panel slider holds the throttle."],
            ["settings.ctlShipDoors", "In the command ship — her doors stand in the seat, bottom right, and the mouse works them and the stick and the throttle slider the same as a thumb: Bring her down lands her · Step out leaves the seat (already on the ground, she settles where she sits and lets you out — the way out is never refused) · Recovery is her rescue door: refuel, call the carrier, tow."],
                ["settings.ctlHud", "H hides the whole ground HUD — the hot switch. The little radar stays, live; tap it (or press H again) and everything comes back exactly as you left it. On touch, the rail's Hide HUD button is the same switch."],
          ["settings.ctlDoor", "Leaving the ground — there is no exit button. Walk to your command center's door (it is marked ▯ on the radar) and step through. The fight stays live the whole way there — the walk is yours, and so is what happens on it."],
              ].map(([key, fallback]) => (
                <p key={key} className="text-[11px] leading-snug text-text-3">{t(key, fallback)}</p>
              ))}
            </div>
          </div>
        </section>

        {/* 4.5 · Notifications — the call-out permission (owner 2026-10-24).
               The browser owns this answer: the page may ask, but once the
               answer is no, only the browser's site settings can change it.
               So every state shows its TRUE line, and the only button is the
               one that can honestly do something in that state. */}
        <section aria-labelledby="settings-notifications" className="space-y-1.5">
          <h3 id="settings-notifications" className="eyebrow">
            {t("settings.notifications", "Notifications")}
          </h3>
          <p className="text-[11px] leading-snug text-text-3">
            {t(
              "settings.notificationsSub",
              "When something lands — a team returns, research finishes — the game calls out on this device instead of sitting silent.",
            )}
          </p>
          <div data-testid="settings-notifications" className="space-y-1.5">
            {notifState === "granted" && (
              <>
                <p className="text-[12px] leading-snug text-emerald-200" data-testid="settings-notifications-state">
                  {t(
                    "settings.notifOn",
                    "On — landings call out on this device. Turn off any time in the browser's site settings.",
                  )}
                </p>
                {/* The push switch: only where an account door exists
                    (the sheet's player record carries the token). */}
                {player?.token &&
                  (pushOff ? (
                    <>
                      <p className="text-[12px] leading-snug text-zinc-300">
                        {t(
                          "settings.pushOff",
                          "Phone call-outs are off on this device — a strike's warning cannot reach a closed game here.",
                        )}
                      </p>
                      <button
                        type="button"
                        data-testid="settings-push-action"
                        onClick={() => {
                          void turnOnPush();
                        }}
                        className="min-h-[44px] rounded-lg border border-cyan-300/40 bg-cyan-950/70 px-3 text-[12px] font-bold text-cyan-100 active:scale-[0.97]"
                      >
                        {t("settings.pushTurnOn", "Turn on phone call-outs")}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      data-testid="settings-push-action"
                      onClick={() => {
                        void turnOffPush();
                      }}
                      className="min-h-[44px] rounded-lg border border-white/20 bg-black/50 px-3 text-[12px] font-bold text-zinc-200 active:scale-[0.97]"
                    >
                      {t("settings.pushTurnOff", "Turn off phone call-outs on this device")}
                    </button>
                  ))}
              </>
            )}
            {notifState === "default" && (
              <>
                <p className="text-[12px] leading-snug text-zinc-300" data-testid="settings-notifications-state">
                  {t("settings.notifOff", "Off — nothing can call out yet.")}
                </p>
                <button
                  type="button"
                  data-testid="settings-notifications-action"
                  onClick={() => {
                    void askNotifications();
                  }}
                  className="min-h-[44px] rounded-lg border border-cyan-300/40 bg-cyan-950/70 px-3 text-[12px] font-bold text-cyan-100 active:scale-[0.97]"
                >
                  {t("settings.notifTurnOn", "Turn on notifications")}
                </button>
              </>
            )}
            {notifState === "denied" && (
              <>
                <p className="text-[12px] leading-snug text-amber-200" data-testid="settings-notifications-state">
                  {t(
                    "settings.notifBlocked",
                    "Blocked — the browser said no. Allow notifications in the browser's site settings, then check again.",
                  )}
                </p>
                <button
                  type="button"
                  data-testid="settings-notifications-action"
                  onClick={() => {
                    void askNotifications();
                  }}
                  className="min-h-[44px] rounded-lg border border-white/20 bg-black/50 px-3 text-[12px] font-bold text-zinc-200 active:scale-[0.97]"
                >
                  {t("settings.notifCheck", "Check again")}
                </button>
              </>
            )}
            {notifState === "unsupported" && (
              <p className="text-[12px] leading-snug text-zinc-400" data-testid="settings-notifications-state">
                {t("settings.notifUnsupported", "This browser doesn't support notifications.")}
              </p>
            )}
          </div>
        </section>

        {/* 5 · On this device — the app shell: install it, and what it may keep.
               Both rows are silent when there is nothing true to say: no install
               path renders nothing, and a browser without the StorageManager API
               renders no storage line. */}
        <section aria-labelledby="settings-device" className="space-y-1.5">
          <h3 id="settings-device" className="eyebrow">
            {t("device.title")}
          </h3>
          <p className="text-[11px] leading-snug text-text-3">
            {t(
              "settings.deviceSub",
              "The app itself on this device — install it, and what it may keep here.",
            )}
          </p>
          <InstallAffordance variant="row" />
          <h4 className="eyebrow pt-1">{t("storage.title")}</h4>
          <StorageNote />
          {/* 6 · The bundled translator — downloaded unprompted, never a pack to
                 choose, never a prompt; its progress is real bytes. */}
          <h4 className="eyebrow pt-1">{t("translator.title")}</h4>
          <p className="text-[11px] leading-snug text-text-3">{t("translator.sub")}</p>
          <TranslatorNote />
          {/* The build stamp: which version of the app is this copy? If the app
              ever stops updating, read this — it names the exact build. */}
          <p className="px-1 pt-2 text-[11px] text-text-3" data-testid="build-stamp">
            Build {BUILD_SHA}
          </p>
        </section>
      </div>
    </Sheet>
  );
}
