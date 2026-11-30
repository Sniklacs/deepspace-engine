import { useEffect, useState, type FormEvent } from "react";
import { useT } from "~/components/i18n/I18n";
import { IS_PORTAL_BUILD } from "~/game/site-origin";
import { betaSignupProbeUrl, betaSignupTarget } from "~/game/beta-signup-target";
import { readBetaSignupMemory, rememberBetaSignup } from "~/game/beta-signup-memory";

/**
 * BetaSignupPanel — the Early Access door on the landing page (owner
 * 2026-10-25). Short spelled-out lines, one fact per line, the way the
 * whole game talks:
 *
 *   BETA — OPENING IN DAYS / EARLY ACCESS — SIGN UP NOW
 *   keep-everything-you-buy · supplies-don't-carry · boost + beta extra
 *   [ email ] [ SIGN UP ]  →  "You're on the list…"
 *
 * Self-contained on purpose: it mounts as one overlay on the landing
 * scene (IntroSequence's done phase) and ports to the collage landing
 * unchanged. POST /api/beta-signup stores the email; since Nov 29 2026
 * the route also sends the welcome letter when a sender key is
 * configured (beta-mailer.ts) — the panel itself still sends nothing.
 * Collapsible to a slim bar (Exit Law: a panel
 * is never a trap), and the input opens empty (inputs open empty, game-wide).
 *
 * THE DOOR STAYS CLEAR (owner hit the trap 2026-10-25, minutes after the
 * art-wave pour): on the StarMap screen this panel mounts COLLAPSED
 * (`defaultCollapsed`) — just the slim bar docked at the lower edge —
 * because the expanded card covered the map's world-pick targets and a
 * signup must never gate the way in. Expanded, it behaves as a bottom
 * sheet: height capped, its own internal scroll, the map above it stays
 * visible and tappable, and Hide folds it back to the bar.
 *
 * THE SIGN-UP STICKS (owner amendments, Nov 18 2026): a successful
 * signup is remembered on this device (game/beta-signup-memory.ts), and
 * on any later visit — the panel now stands on every landing scene via
 * BetaSignupDoor — the window's resting state is the "You're on the
 * list" view with the signed-up email(s) showing, never a blank form
 * pretending nothing happened. The saved state NEVER locks the window:
 * the done view carries a "Sign up another email" door to a fresh form,
 * and each new success joins the remembered list.
 */

type PanelState =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "done" }
  | { kind: "reconnecting" }
  | { kind: "error"; messageKey: "beta.invalid" | "beta.failed" };

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function BetaSignupPanel({
  defaultCollapsed = false,
}: {
  /** Mount as the slim bar instead of the full card (StarMap screen —
   *  the map's pick targets must never sit under this panel). */
  defaultCollapsed?: boolean;
} = {}) {
  const t = useT();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<PanelState>({ kind: "idle" });
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  // The emails this device has already signed up (owner amendment,
  // Nov 18 2026). Loaded on mount — the server holds the signups; this
  // is the visitor's own proof on their own screen.
  const [remembered, setRemembered] = useState<string[]>([]);

  // THE SIGN-UP STICKS: a device with a remembered signup opens on the
  // list state, not a blank form. Declared before the portal probe so
  // the probe's idle-only degrade can never paint over it.
  useEffect(() => {
    const saved = readBetaSignupMemory();
    if (saved.length > 0) {
      setRemembered(saved);
      setState((s) => (s.kind === "idle" ? { kind: "done" } : s));
    }
  }, []);

  // THE PORTAL'S HONEST DEGRADE (Nov 12 2026 hub rebuild): the hub owns
  // no database — its form posts to production's endpoint. Before
  // offering a form that cannot land, the portal build probes
  // production's health (CORS-open by design); if production does not
  // answer UP, the panel shows the "being reconnected" state instead.
  // World builds post same-origin and never probe.
  useEffect(() => {
    const probeUrl = betaSignupProbeUrl(IS_PORTAL_BUILD);
    if (!probeUrl) return;
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 6000);
    fetch(probeUrl, { signal: ctrl.signal })
      .then(async (res) => {
        const body = (await res.json().catch(() => null)) as { status?: string } | null;
        if (!res.ok || body?.status !== "up") {
          setState((s) => (s.kind === "idle" ? { kind: "reconnecting" } : s));
        }
      })
      .catch(() => {
        setState((s) => (s.kind === "idle" ? { kind: "reconnecting" } : s));
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (state.kind === "sending" || state.kind === "done") return;
    const value = email.trim();
    if (!EMAIL_SHAPE.test(value)) {
      setState({ kind: "error", messageKey: "beta.invalid" });
      return;
    }
    setState({ kind: "sending" });
    try {
      const res = await fetch(betaSignupTarget(IS_PORTAL_BUILD), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: value }),
      });
      if (res.ok) {
        // Remember it on this device before showing the list state, so
        // the email that just landed is the first thing the state shows.
        setRemembered(rememberBetaSignup(value));
        setState({ kind: "done" });
      } else if (res.status === 400) {
        setState({ kind: "error", messageKey: "beta.invalid" });
      } else {
        setState({ kind: "error", messageKey: "beta.failed" });
      }
    } catch {
      setState({ kind: "error", messageKey: "beta.failed" });
    }
  }

  if (collapsed) {
    return (
      <button
        type="button"
        data-testid="beta-signup-show"
        onClick={() => {
          setCollapsed(false);
          // The list is the resting state: a device that has signed up
          // re-opens on its proof, even if an "another email" form was
          // left standing when the panel was last folded.
          if (remembered.length > 0) {
            setState((s) => (s.kind === "idle" ? { kind: "done" } : s));
          }
        }}
        className="min-h-[44px] w-full rounded-xl border border-amber-300/40 bg-black/70 px-4 py-2 text-sm font-bold tracking-widest text-amber-200 backdrop-blur-sm hover:bg-black/85"
      >
        {t("beta.show", "BETA — SIGN UP")}
      </button>
    );
  }

  return (
    <section
      data-testid="beta-signup-panel"
      aria-label={t("beta.headline", "BETA — OPENING IN DAYS")}
      className="relative max-h-[62dvh] w-full overflow-y-auto overscroll-contain rounded-2xl border border-amber-300/30 bg-zinc-950/85 px-5 py-4 text-zinc-100 shadow-2xl backdrop-blur-md"
    >
      <button
        type="button"
        data-testid="beta-signup-hide"
        onClick={() => setCollapsed(true)}
        className="absolute right-2 top-2 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg px-2 text-xs font-semibold uppercase tracking-wider text-zinc-400 hover:text-zinc-100"
      >
        {t("beta.hide", "Hide")}
      </button>

      <h2 className="pr-14 text-lg font-black tracking-wide text-amber-200">
        {t("beta.headline", "BETA — OPENING IN DAYS")}
      </h2>
      <p className="mt-0.5 text-sm font-bold tracking-widest text-zinc-100">
        {t("beta.kicker", "EARLY ACCESS — SIGN UP NOW")}
      </p>

      <ul className="mt-3 space-y-1 text-sm leading-snug text-zinc-300">
        <li className="text-base font-bold text-zinc-50">{t("beta.keep", "Beta players keep everything they buy — and more.")}</li>
        <li>{t("beta.regrant", "Every purchase is re-granted in full at launch.")}</li>
        <li>{t("beta.supplies", "Supplies earned in beta do not carry over.")}</li>
        <li>{t("beta.boost", "Beta testers get a starting boost at launch — plus a beta-only extra.")}</li>
      </ul>

      {state.kind === "done" ? (
        <div className="mt-4">
          <p data-testid="beta-signup-done" className="rounded-lg bg-emerald-400/10 px-3 py-2.5 text-sm font-semibold text-emerald-200">
            {t("beta.done", "You're on the list. Watch your inbox — the gates open in days.")}
          </p>
          {remembered.length > 0 ? (
            <>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                {t("beta.onList", "On the list from this device:")}
              </p>
              <ul data-testid="beta-signup-remembered" className="mt-1 space-y-0.5 text-sm font-semibold text-zinc-100">
                {remembered.map((addr) => (
                  <li key={addr}>{addr}</li>
                ))}
              </ul>
            </>
          ) : null}
          {/* NEVER LOCKED (owner amendment, Nov 18 2026): the saved
              state always carries the door to one more signup — a
              friend, a second email — a fresh blank form, no clearing
              or fighting the remembered list. */}
          <button
            type="button"
            data-testid="beta-signup-another"
            onClick={() => {
              setEmail("");
              setState({ kind: "idle" });
            }}
            className="mt-3 flex min-h-[44px] items-center rounded-lg border border-amber-300/40 px-4 text-sm font-bold tracking-widest text-amber-200 hover:bg-white/5"
          >
            {t("beta.another", "Sign up another email")}
          </button>
        </div>
      ) : state.kind === "reconnecting" ? (
        <p data-testid="beta-signup-reconnecting" className="mt-4 rounded-lg bg-amber-400/10 px-3 py-2.5 text-sm font-semibold text-amber-200">
          {t("beta.reconnecting", "Signups are being reconnected — the list reopens shortly. The worlds above are open: pick one and play meanwhile.")}
        </p>
      ) : (
        <form onSubmit={submit} className="mt-4" noValidate>
          {/* Hans Nov 29 2026: the pours line, right by the email field
              where a visitor reads it before signing up. */}
          <p className="mb-2.5 text-sm leading-snug text-zinc-200">
            {t("beta.pours", "Sign up with email and receive up-to-date pours and development progress.")}
          </p>
          <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400" htmlFor="beta-signup-email">
            {t("beta.emailLabel", "Email address")}
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id="beta-signup-email"
              data-testid="beta-signup-email"
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (state.kind === "error") setState({ kind: "idle" });
              }}
              placeholder={t("beta.emailPlaceholder", "you@example.com")}
              className="min-h-[48px] min-w-0 flex-1 rounded-lg border border-white/15 bg-white/5 px-3 text-base text-zinc-100 placeholder:text-zinc-500 focus:border-amber-300/60 focus:outline-none"
            />
            <button
              type="submit"
              data-testid="beta-signup-submit"
              disabled={state.kind === "sending"}
              className="min-h-[48px] shrink-0 rounded-lg bg-amber-400 px-4 text-sm font-black tracking-widest text-zinc-950 hover:bg-amber-300 disabled:opacity-60"
            >
              {state.kind === "sending" ? t("beta.signingUp", "Signing up…") : t("beta.signup", "SIGN UP")}
            </button>
          </div>
          {state.kind === "error" ? (
            <p data-testid="beta-signup-error" className="mt-2 text-sm font-medium text-red-300">
              {t(state.messageKey, state.messageKey === "beta.invalid" ? "That email doesn't look right. Check it and try again." : "Something went wrong. Please try again.")}
            </p>
          ) : null}
        </form>
      )}
    </section>
  );
}
