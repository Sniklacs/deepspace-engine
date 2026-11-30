import { useT } from "~/components/i18n/I18n";
import { KNOWN_SERVERS, isTestServer } from "~/game/servers";

/**
 * PortalPlayGate — what /play serves on the PORTAL HUB build (Nov 12
 * 2026). The hub is not a seventh world: it founds no colonies and holds
 * no saves, so the game shell never mounts here. A visitor who lands on
 * the hub's /play (an old link, a typed URL) gets the plain truth and
 * the six doors — each an anchor to that world's own origin, the TEST
 * world labelled TEST — plus the way back to the hub landing.
 */
export default function PortalPlayGate() {
  const t = useT();
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#070910] px-4 py-10 text-zinc-100">
      <main className="w-full max-w-md" data-testid="portal-play-gate">
        <h1 className="text-2xl font-black tracking-wide text-amber-200">
          {t("portal.gateTitle", "This is the Portal — not a world")}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-zinc-300">
          {t(
            "portal.gateBody",
            "No colonies are founded here. Pick a world, and your tap carries you to that world's own door, where your colony is claimed on its own ground.",
          )}
        </p>

        <h2 className="mt-6 text-xs font-bold uppercase tracking-[0.2em] text-zinc-400">
          {t("portal.gateDoors", "Choose your world")}
        </h2>
        <ul className="mt-3 space-y-2">
          {KNOWN_SERVERS.map((server) => (
            <li key={server.id}>
              <a
                href={server.url}
                data-testid={`portal-door-${server.id}`}
                className="flex min-h-[52px] items-center justify-between gap-3 rounded-xl border border-white/12 bg-white/5 px-4 py-3 hover:border-amber-300/50 hover:bg-white/10"
              >
                <span>
                  <span className="block text-base font-bold text-zinc-50">{server.name}</span>
                  <span className="block text-xs text-zinc-400">{server.raceName}</span>
                </span>
                {isTestServer(server) ? (
                  <span
                    data-testid="server-test-badge"
                    className="shrink-0 rounded-full border border-amber-300/60 bg-amber-950/60 px-2 py-0.5 text-[11px] font-extrabold tracking-widest text-amber-200"
                  >
                    ⚠ {t("servers.testWorld", "TEST WORLD")}
                  </span>
                ) : null}
              </a>
            </li>
          ))}
        </ul>

        <p className="mt-6 text-center">
          <a href="/" className="text-sm font-semibold text-amber-300 underline-offset-4 hover:underline">
            ← {t("starmap.backToSolarSystem", "Back to Solar System")}
          </a>
        </p>
      </main>
    </div>
  );
}
