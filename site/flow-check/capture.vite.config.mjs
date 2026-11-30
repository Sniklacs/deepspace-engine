// Standalone build for the sound-proof capture page: bundles ONLY the
// game's audio modules (battle-sfx + sound) into one script the
// capture driver can serve itself — the app's own dev server is an
// SSR shell and will not serve a bare harness page.
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export default {
  root: path.resolve(here, ".."),
  logLevel: "warn",
  publicDir: false, // the capture server maps /audio itself; copying the game's public/ would bloat the bundle
  build: {
    outDir: process.env.CAP_OUT || path.join(here, ".cap-dist"),
    emptyOutDir: true,
    rollupOptions: { input: path.join(here, "sound-proof-capture.html") },
  },
};
