import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/download")({
  component: DownloadPage,
});

/**
 * THE DOWNLOAD PAGE (owner ruling, Nov 22 2026): the game is a downloadable
 * app from theunboundgame.com — the browser was the build's fast path, never
 * his order. One page, one big DOWNLOAD button, three short install lines.
 * The APK itself rides in public/ (the-unbound.apk) so this same page works
 * on every world the batch pours to; app-version.json beside it is what the
 * app's front door checks for updates. Android-only this pass (iOS is a
 * later decision on the owner's word).
 */
const INK = "#e8ecf4";
const DIM = "#9aa7bd";
const EMBER = "#ff9e3d";

function DownloadPage() {
  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#070910",
        color: INK,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "48px 20px 40px",
        fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
        textAlign: "center",
      }}
    >
      <img src="/icons/icon-192.png" alt="The Unbound mark" width={92} height={92} />
      <h1 style={{ marginTop: 16, fontSize: 30, letterSpacing: 4, fontWeight: 800 }}>
        THE UNBOUND
      </h1>
      <p style={{ marginTop: 10, color: DIM, fontSize: 16, lineHeight: 1.5, maxWidth: 430 }}>
        The game as an app.
        <br />
        Fullscreen. No browser. Your colony is where you left it.
      </p>

      <a
        href="/the-unbound.apk"
        download
        style={{
          marginTop: 30,
          display: "block",
          width: "100%",
          maxWidth: 430,
          background: EMBER,
          color: "#1a1206",
          fontSize: 21,
          fontWeight: 800,
          letterSpacing: 1,
          padding: "18px 20px",
          borderRadius: 14,
          textDecoration: "none",
        }}
      >
        DOWNLOAD
      </a>
      <p style={{ marginTop: 10, color: DIM, fontSize: 13 }}>
        Version 1.0.0 · Android · Free
      </p>

      <ol
        style={{
          marginTop: 34,
          maxWidth: 430,
          textAlign: "left",
          color: INK,
          fontSize: 16,
          lineHeight: 1.55,
          paddingLeft: 22,
        }}
      >
        <li>Tap DOWNLOAD. The app file comes down.</li>
        <li>Open the file. Android asks you to allow the install — tap Allow.</li>
        <li>Tap Install. The Unbound lands on your home screen.</li>
      </ol>

      <p style={{ marginTop: 30, color: DIM, fontSize: 14, lineHeight: 1.5, maxWidth: 430 }}>
        No store account needed.
        <br />
        All six worlds are inside the app — pick yours at the door.
      </p>

      <Link
        to="/"
        style={{ marginTop: "auto", paddingTop: 36, color: EMBER, fontSize: 15 }}
      >
        ← Back to the game
      </Link>
    </main>
  );
}
