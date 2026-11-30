// BattleSideRail — the battle's auxiliary panels parked as slim tabs down
// the side edge (owner 2026-10-24, verbatim in force: "All that other
// bullshit put it down the side with tabs so you can just open it up that
// way and they slide open… I want them in windows where you can
// minimize.").
//
// THE PATTERN: every auxiliary battle panel lives on the rail —
//   • a slim TAB docked to the right edge names the panel;
//   • tap the tab → the panel SLIDES OPEN from that side, over the
//     field's edge, as a window (draggable bar, minimize button);
//   • minimize / fold returns it to its tab;
//   • the battlefield stays visible and pannable the whole time.
//
// STATE MODEL: window-backed panels (Squads / Controls / Enemy Forces)
// ride the window-store — the tab is that window's tray chip, docked to
// the side in battle: the same open/minimized truth, a second face of it.
// COMMS (the battle voice console: channel, hails, field reports, the
// 🎙 lane) is scene state in the battle-scene UI store (commsStashed) —
// the console was an inline deck block, never a window; the rail gives
// it the window treatment (float, drag, minimize-to-tab) in place.
//
// The field-report bubbles dock against the rail too (CommsBubbles): the
// stack lives in the rail's column, and the comms tab carries the unread
// badge, so a report is one tap from the channel that answers it.

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  subscribeSceneUI,
  sceneUISnapshot,
  sceneUIServerSnapshot,
  setCommsStashed,
} from "../../game/war/battle-scene-ui-store";
import {
  subscribeWindows,
  windowSnapshot,
  windowServerSnapshot,
  openWindow,
  minimizeWindowByKind,
  isWindowOpen,
  type WindowKind,
} from "../../game/windows/window-store";
import { battleSfx } from "../../game/war/battle-sfx";
import {
  squadsWindowIntroduced,
  markSquadsWindowIntroduced,
  useTutFocus,
} from "../../game/tutorial/ui-store";
import {
  requestSettingsOpen,
  settingsDoorHostServerSnapshot,
  settingsDoorHostSnapshot,
  subscribeSettingsDoor,
} from "../../game/settings-door";
import { useDeviceSettings, useT } from "../i18n/I18n";

const TAB =
  "pointer-events-auto flex min-h-[52px] w-12 flex-col items-center justify-center gap-0.5 rounded-l-xl border border-r-0 px-0.5 py-1.5 backdrop-blur-md transition active:scale-[0.96]";
const TAB_ON = "border-cyan-300/60 bg-cyan-950/75 text-cyan-100";
const TAB_OFF = "border-white/15 bg-black/60 text-zinc-300";

function RailTab({
  testid,
  icon,
  label,
  open,
  badge,
  gated,
  highlight,
  onTap,
  boxStyle,
  iconStyle,
  labelStyle,
}: {
  testid: string;
  icon: string;
  label: string;
  open: boolean;
  badge?: number;
  gated?: boolean;
  /** POINT, DON'T OPEN (owner 2026-11-05): an unopened door the player
   *  has never found pulses amber until he opens it himself once. */
  highlight?: boolean;
  onTap: () => void;
  /** THE DISPLAY DIALS REACH THE BOARD (owner, Nov 8 2026): the tab's
   *  box rides HUD scale and its words ride HUD text size — computed by
   *  the rail from the device record, the ground's own mechanism. */
  boxStyle?: { width: number; minHeight: number };
  iconStyle?: { fontSize: number };
  labelStyle?: { fontSize: number };
}) {
  const pointing = !!highlight && !open;
  return (
    <button
      type="button"
      onClick={onTap}
      data-testid={testid}
      data-open={open ? "yes" : "no"}
      data-highlight={pointing ? "yes" : "no"}
      aria-pressed={open}
      aria-label={label}
      title={label}
      style={boxStyle}
      className={`${TAB} ${open ? TAB_ON : TAB_OFF} ${
        pointing
          ? "animate-pulse border-amber-300/80 bg-amber-950/70 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.45)]"
          : ""
      }`}
    >
      <span className="relative text-[15px] leading-none" style={iconStyle}>
        {icon}
        {badge !== undefined && badge > 0 && (
          <span
            data-testid="rail-comms-badge"
            className="absolute -right-3 -top-2 rounded-full bg-amber-400 px-1 text-[9px] font-bold tabular-nums text-black"
          >
            {badge}
          </span>
        )}
      </span>
      <span className="w-full break-words text-center text-[8px] font-bold leading-[1.05]" style={labelStyle}>
        {label}
        {gated ? "…" : ""}
      </span>
    </button>
  );
}

export function BattleSideRail({
  battleId,
  commsUnread,
}: {
  /** Windows opened from here are pinned to this battle (owner 2026-10-14). */
  battleId?: string;
  /** Unread field reports — the comms tab carries the count. */
  commsUnread: number;
}) {
  const t = useT();
  // THE TUTORIAL'S POINTING HAND (tutorial-rebuild, Nov 11 2026): while
  // a lesson step is ABOUT a tab, that tab pulses — he points at what he
  // names. Outside the tutorial the focus is always null and nothing
  // changes.
  const tutFocus = useTutFocus();
  const ui = useSyncExternalStore(subscribeSceneUI, sceneUISnapshot, sceneUIServerSnapshot);
  useSyncExternalStore(subscribeWindows, windowSnapshot, windowServerSnapshot);
  // THE SETTINGS DOOR'S HOST GATE (owner, Nov 8 2026): the settings tab
  // below renders only while a host stands to answer its request — the
  // same Button Law gate the ground rail's tab carries, so the tab can
  // never stand as a dead button.
  const settingsHost = useSyncExternalStore(
    subscribeSettingsDoor,
    settingsDoorHostSnapshot,
    settingsDoorHostServerSnapshot,
  );
  // THE DISPLAY DIALS ON THE BOARD (owner, Nov 8 2026): HUD scale
  // re-prices the tabs' boxes, HUD text size their words — live, the
  // moment the sheet's sliders move, through the device record (the
  // ground HUD's own mechanism; the dials win over the design size,
  // and the 44px tap floor no dial may cross still holds).
  const device = useDeviceSettings();
  const tabBox = {
    width: Math.max(44, Math.round(48 * device.hudScale)),
    minHeight: Math.max(44, Math.round(52 * device.hudScale)),
  };
  const tabIcon = { fontSize: Math.round(15 * device.hudText) };
  const tabLabel = { fontSize: Math.max(8, Math.round(8 * device.hudText)) };

  const squadsOpen = isWindowOpen("battle-squads");
  const controlsOpen = isWindowOpen("battle-controls");
  const enemyForcesOpen = isWindowOpen("battle-enemy-forces");
  const battlesOpen = isWindowOpen("battles");
  const ralliesOpen = isWindowOpen("rallies");

  // The squads tab points until the player has opened the window himself
  // once (device-learned, owner 2026-11-05) — then it never nags again.
  const [squadsIntroduced, setSquadsIntroduced] = useState(() =>
    squadsWindowIntroduced(),
  );
  useEffect(() => {
    if (squadsOpen && !squadsIntroduced) {
      markSquadsWindowIntroduced();
      setSquadsIntroduced(true);
    }
  }, [squadsOpen, squadsIntroduced]);

  /** Tab = the window's second face: visible → park it; parked or closed
   *  → raise it (the window-store applies battle exclusivity, as the
   *  launcher strip's opens always have). */
  const toggleWindow = (kind: WindowKind, titleFallback: string) => {
    battleSfx.uiClick();
    if (kind === "battle-enemy-forces" && !enemyForcesOpen && !ui.scoutIntelReady) {
      // The scout gate, identical to the launcher's: the button is always
      // there; before the flyby returns it answers with the refusal sound
      // and its label says what's missing.
      battleSfx.orderRejected();
      return;
    }
    if (isWindowOpen(kind)) minimizeWindowByKind(kind);
    else openWindow(kind, { titleFallback, props: { battleId } });
  };

  return (
    <div
      className="pointer-events-none absolute right-0 top-1/2 z-40 flex -translate-y-1/2 flex-col items-end gap-1.5"
      data-testid="battle-side-rail"
      role="toolbar"
      aria-label="Battle panels"
    >
      <RailTab
        testid="rail-tab-comms"
        icon="📻"
        label={t("comms.title", "Comms")}
        open={!ui.commsStashed}
        highlight={tutFocus === "comms-tab"}
        badge={commsUnread}
        boxStyle={tabBox}
        iconStyle={tabIcon}
        labelStyle={tabLabel}
        onTap={() => {
          battleSfx.uiClick();
          setCommsStashed(!ui.commsStashed);
        }}
      />
      <RailTab
        testid="rail-tab-squads"
        icon="🪖"
        label={t("windows.battleSquadsTitle", "Squads")}
        open={squadsOpen}
        highlight={!squadsIntroduced || tutFocus === "squads-tab"}
        boxStyle={tabBox}
        iconStyle={tabIcon}
        labelStyle={tabLabel}
        onTap={() => toggleWindow("battle-squads", "Squads")}
      />
      <RailTab
        testid="rail-tab-controls"
        icon="⚙"
        label={t("windows.battleControlsTitle", "Battle controls")}
        open={controlsOpen}
        highlight={tutFocus === "controls-tab"}
        boxStyle={tabBox}
        iconStyle={tabIcon}
        labelStyle={tabLabel}
        onTap={() => toggleWindow("battle-controls", "Battle controls")}
      />
      <RailTab
        testid="rail-tab-enemy-forces"
        icon="🎯"
        label={t("windows.battleEnemyForcesTitle", "Enemy Forces")}
        open={enemyForcesOpen}
        highlight={tutFocus === "enemy-tab"}
        gated={!ui.scoutIntelReady && !enemyForcesOpen}
        boxStyle={tabBox}
        iconStyle={tabIcon}
        labelStyle={tabLabel}
        onTap={() => toggleWindow("battle-enemy-forces", "Enemy Forces")}
      />
      {/* THE BATTLES TAB (owner 2026-11-12): the board's door to the
          OTHER battles — Battles left the bottom nav for a floating
          button + window, and a commander mid-fight is exactly who
          needs to jump fronts (exit-anytime / many-battles). The tab
          raises the Battles window: unpinned (it is the hub BETWEEN
          battles, never one battle's glass), listing every fight he
          has going, each row joining that battle outright. In the
          pre-account door's battle the same window renders the guided
          row alone — the only battle there is there — so the tab is
          never a dead button. */}
      <RailTab
        testid="rail-tab-battles"
        icon="⚔️"
        label={t("nav.battles", "Battles")}
        open={battlesOpen}
        boxStyle={tabBox}
        iconStyle={tabIcon}
        labelStyle={tabLabel}
        onTap={() => {
          battleSfx.uiClick();
          if (isWindowOpen("battles")) minimizeWindowByKind("battles");
          else openWindow("battles");
        }}
      />
      {/* THE RALLIES TAB (owner 2026-11-20): the board's door to the
          Rallies window — rallies being called and rallies going on,
          one tap from the fight, because a rally call is exactly what
          a commander mid-battle must not miss. The window is
          shell-hosted (it reads the account's rally store), so the
          tab stands only while a shell host stands — the Settings
          tab's gate — and can never stand as a dead button in the
          pre-account door, where no account and no rallies exist. */}
      {settingsHost ? (
        <RailTab
          testid="rail-tab-rallies"
          icon="📯"
          label={t("ralliesWin.fabLabel", "Rallies")}
          open={ralliesOpen}
          boxStyle={tabBox}
          iconStyle={tabIcon}
          labelStyle={tabLabel}
          onTap={() => {
            battleSfx.uiClick();
            if (isWindowOpen("rallies")) minimizeWindowByKind("rallies");
            else openWindow("rallies");
          }}
        />
      ) : null}
      {/* THE SETTINGS TAB (owner, Nov 8 2026 ~22:55 EST: "Can I get
          settings on the board so I can readjust sizes of shit like we
          talked about — I talked about a settings icon"). The Settings
          door stood on the shell ribbon and the ground rail, but the
          battle board — where he was fighting — had no road to the
          dials at all. This tab is that road: the gear, the WORD
          "Settings" standing on it (the word, per his ruling — never a
          bare icon), asking the one host (play.tsx) to open the ONE
          sheet over the battle. The sheet is a sheet, not a leave: the
          battle stays mounted beneath it, its clock keeps its own law,
          and closing returns the commander to the exact fight. The
          Controls tab's gear is the battle deck's own; this one is
          labeled, and it answers to the shell. Rendered only while a
          host stands, so it can never be a dead button. */}
      {settingsHost ? (
        <RailTab
          testid="rail-tab-settings"
          icon="⚙"
          label={t("settings.open", "Settings")}
          open={false}
          boxStyle={tabBox}
          iconStyle={tabIcon}
          labelStyle={tabLabel}
          onTap={() => {
            battleSfx.uiClick();
            requestSettingsOpen();
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * BattleCommsPanel — the comms console's window on the rail. Stashed, it
 * renders nothing: the 📻 tab is its face. Open, it slides in from the
 * right edge over the field, with a title bar the commander can DRAG to
 * reposition and a − button that folds it back to its tab. The console
 * inside keeps its full function (channel, hails, receipts, 🎙 lane) —
 * this chrome only gives it the window treatment the owner ordered.
 */
export function BattleCommsPanel({
  variant,
  children,
}: {
  variant: "embedded" | "fullscreen";
  children: ReactNode;
}) {
  const t = useT();
  const ui = useSyncExternalStore(subscribeSceneUI, sceneUISnapshot, sceneUIServerSnapshot);
  const [entered, setEntered] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const panelRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    id: number;
    startX: number;
    startY: number;
    baseX: number;
    baseY: number;
    rect: DOMRect;
    parentRect: DOMRect;
  } | null>(null);

  const stashed = ui.commsStashed;
  useEffect(() => {
    if (stashed) {
      setEntered(false);
      return;
    }
    const r = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(r);
  }, [stashed]);

  if (stashed) return null;

  const onBarDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return; // the − button is not a drag handle
    const panel = panelRef.current;
    if (!panel || !panel.offsetParent) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseX: offset.x,
      baseY: offset.y,
      rect: panel.getBoundingClientRect(),
      parentRect: (panel.offsetParent as HTMLElement).getBoundingClientRect(),
    };
  };
  const onBarMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    const pw = d.parentRect.width;
    const ph = d.parentRect.height;
    const curLeft = d.rect.left - d.parentRect.left;
    const curTop = d.rect.top - d.parentRect.top;
    const wantLeft = curLeft + (e.clientX - d.startX);
    const wantTop = curTop + (e.clientY - d.startY);
    // Keep a grab's width of the panel and its title bar on the field.
    const clampLeft = Math.max(-d.rect.width + 64, Math.min(pw - 64, wantLeft));
    const clampTop = Math.max(0, Math.min(ph - 40, wantTop));
    setOffset({ x: d.baseX + (clampLeft - curLeft), y: d.baseY + (clampTop - curTop) });
  };
  const onBarUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.id === e.pointerId) dragRef.current = null;
  };

  return (
    <div
      ref={panelRef}
      data-testid="battle-comms-panel"
      className="absolute right-14 z-40 w-[min(430px,calc(100%-4.5rem))]"
      style={{
        top:
          variant === "fullscreen"
            ? "calc(env(safe-area-inset-top) + 7.25rem)"
            : "0.5rem",
        transform: `translate(${offset.x + (entered ? 0 : 24)}px, ${offset.y}px)`,
        opacity: entered ? 1 : 0,
        transition: "transform .22s ease-out, opacity .22s ease-out",
      }}
    >
      <div className="overflow-hidden rounded-xl border border-white/15 shadow-2xl">
        <div
          className="flex touch-none select-none items-center justify-between gap-2 border-b border-white/10 bg-black/75 px-2.5 py-1 backdrop-blur-md"
          style={{ cursor: "grab" }}
          onPointerDown={onBarDown}
          onPointerMove={onBarMove}
          onPointerUp={onBarUp}
          onPointerCancel={onBarUp}
          data-testid="comms-panel-bar"
        >
          <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-sky-200/90">
            📻 {t("comms.title", "Comms")}
          </span>
          <button
            type="button"
            onClick={() => {
              battleSfx.blip();
              setCommsStashed(true);
            }}
            data-testid="comms-panel-minimize"
            aria-label={t("windows.minimize", "Minimize")}
            className="flex min-h-[36px] min-w-[44px] items-center justify-center rounded-md border border-white/15 bg-black/50 text-[15px] font-bold text-zinc-200 active:scale-[0.95]"
          >
            −
          </button>
        </div>
        <div className="max-h-[62vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
