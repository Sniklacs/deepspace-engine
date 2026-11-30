// BottomNav — the fixed 64px slot bar (game-ui-shell-spec §1.3).
//
// The fixed slots (Cradle · Exploration · Lab · Armory · Barracks · Loadout ·
// Formations · Arena · Alliance · Circuit · World …). BATTLES IS NOT A
// SLOT ANY MORE (owner 2026-11-11/12): it left the nav row for the
// floating Battles button (AppShell) and its Battles window — the war
// slot's Tab id lives on in nav-slots because the Battles PAGE still
// exists (it is the battle-entry host the window's Join walks to), but
// no nav surface renders it. On narrow screens the strip scrolls
// horizontally so every tab keeps a readable 68px minimum instead of
// being crushed; the active tab scrolls itself into view. The active
// slot is encoded four ways — hue, a top rule, label weight and icon
// stroke — plus `aria-current="page"`; a badge is a real count or an
// "an action awaits" dot with its own aria-label, never colour alone.
import { useEffect, useRef } from "react";
import { NAV } from "../../game/nav-slots";
import type { Tab } from "../../game/nav-slots";
import type { NavBadge } from "../../game/nav-badges";
import { Icon } from "../icons";
import { ReadyDot } from "../ui/ReadyDot";
import { useT } from "../i18n/I18n";
import { Bdi } from "../ui/Bdi";

export default function BottomNav({
  tab,
  onSwitch,
  badges,
}: {
  tab: Tab;
  onSwitch: (t: Tab) => void;
  badges: Record<string, NavBadge>;
}) {
  const t = useT();
  const ids = NAV.filter((n) => !n.war).map((n) => n.id);
  const activeTabRef = useRef<HTMLLIElement | null>(null);
  useEffect(() => {
    activeTabRef.current?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [tab]);
  return (
    <nav
      aria-label={t("nav.sections")}
      data-testid="bottom-nav"
      className="botnav fixed inset-x-0 bottom-0 z-40 border-t border-line-strong bg-surf-1/95 backdrop-blur-sm"
    >
      <ul className="botnav-scroll mx-auto flex h-nav w-full max-w-6xl items-stretch">
        {NAV.filter((n) => ids.includes(n.id)).map((n) => {
          const b = badges[n.id] ?? {};
          const active = tab === n.id;
          const ready = b.lit || (b.count ?? 0) > 0 || b.live;
          return (
            <li key={n.id} ref={active ? activeTabRef : undefined} className="flex-1">
              <button
                type="button"
                id={n.id === "circuit" ? "nav-tab-circuit" : n.id === "beachhead" ? "nav-tab-beachhead" : n.id === "camp" ? "nav-tab-camp" : undefined}
                data-tab={n.id}
                data-testid={`nav-${n.id}`}
                data-ready={b.lit || undefined}
                aria-current={active ? "page" : undefined}
                aria-label={b.label}
                onClick={() => onSwitch(n.id)}
                className={`relative flex h-nav w-full min-w-tap flex-col items-center justify-center gap-0.5 ${
                  active ? "text-ember" : "text-text-3 hover:text-text-2"
                }`}
              >
                {active ? (
                  <span aria-hidden="true" className="absolute inset-x-3 top-0 h-0.5 rounded-full bg-ember" />
                ) : null}
                <Icon name={n.icon} size={24} strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
                <span className={`text-nav leading-none ${active ? "font-semibold" : "font-medium"}`}>
                  {t(`nav.${n.id}`, n.label)}
                </span>
                {b.count ? (
                  <Bdi dir="ltr" className="num absolute end-1/4 top-1.5 text-nav text-ember-soft">{b.count}</Bdi>
                ) : null}
                {b.live ? (
                  <span aria-hidden="true" className="report-blink absolute end-1/4 top-2 h-2 w-2 rounded-full bg-ember" />
                ) : null}
                {ready ? (
                  <ReadyDot label={b.label ?? t("nav.ready", { label: t(`nav.${n.id}`, n.label) })} size="sm" className="absolute end-1/4 top-2" />
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
