// Standalone build for the vehicle-loadout capture page: bundles the
// real fitting surfaces (wheel, window body, Loadout page) with React
// + Tailwind, without the TanStack Start SSR shell.
import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import tsConfigPaths from "vite-tsconfig-paths";

const here = path.dirname(fileURLToPath(import.meta.url));

export default {
  root: path.resolve(here, ".."),
  logLevel: "warn",
  publicDir: false, // the capture server maps /art itself from SITE/public
  plugins: [tailwindcss(), viteReact(), tsConfigPaths()],
  define: { "process.env": "{}" },
  resolve: {
    alias: [
      // engine -> war/alliances -> alliance-transact imports
      // node:async_hooks (server-only); inert on the driven surfaces.
      { find: /^node:async_hooks$/, replacement: path.join(here, "async-hooks-shim.mjs") },
      // store.ts computes paths with path.join at import time and
      // auth.ts default-imports node:crypto — vite's browser-external
      // stubs crash module init; these shims are init-safe.
      { find: /^node:path$/, replacement: path.join(here, "node-path-shim.mjs") },
      { find: /^node:fs$/, replacement: path.join(here, "node-fs-shim.mjs") },
      { find: /^node:crypto$/, replacement: path.join(here, "node-crypto-shim.mjs") },
    ],
  },
  build: {
    outDir: process.env.CAP_OUT || path.join(here, ".cap-dist-vehicle"),
    emptyOutDir: true,
    rollupOptions: { input: path.join(here, "vehicle-loadout-capture.html") },
  },
};
