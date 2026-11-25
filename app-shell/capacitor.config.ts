import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The Unbound — downloadable app shell.
 *
 * Remote-load shape (see DOWNLOADABLE-APP-CHECKPOINT.md): the local web
 * layer is only the front door (www/index.html) listing all six worlds;
 * picking one loads that world's live site inside the app — the whole
 * game, full asset set, nothing stripped (owner redirect, Nov 22 2026).
 * Worlds are separate deployments and players already travel by URL in
 * the web game, so the app hard-codes no world. TEST is in the app,
 * labelled TEST, on the owner's word.
 *
 * allowNavigation keeps travel between the worlds (and a top-level
 * Xsolla paystation redirect) inside the app instead of kicking out to
 * the browser. Payments themselves are untouched — no Play Billing.
 */
const config: CapacitorConfig = {
  appId: "com.theunboundgame.app",
  appName: "The Unbound",
  webDir: "www",
  backgroundColor: "#070910",
  server: {
    allowNavigation: [
      "theunboundgame.com",
      "the-unbound-draconians.vercel.app",
      "grays.theunboundgame.com",
      "nephilim.theunboundgame.com",
      "annunaki.theunboundgame.com",
      "ashtar.theunboundgame.com",
      "xsolla.com",
      "*.xsolla.com",
    ],
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
