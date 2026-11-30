// THE BETA UNSUBSCRIBE DOOR — where a mailed unsubscribe link lands
// (Nov 29 2026, with the update channel).
//
//   GET /api/beta-unsubscribe?e=<email>&t=<token> → off the list
//
// The token is an HMAC of the address under a server-held secret
// (beta-mail.ts), so the link works only for the address it was mailed
// to. A link that checks out removes the address and lands on a plain
// confirmation page; a link that does not check out removes nothing
// and says so, without ever confirming whether an address is on the
// list. It is a raw server page in the reset page's style — no client
// JS, no app shell — because it must work from any mail client on any
// borrowed browser.
//
// WHO CALLS IT. `serve.ts`, the Vite dev-server middleware in
// `vite.config.ts`, and `vercel-entry.ts` — all three hosts answer on
// the same path constant, wired like the beta signup because transport
// answers here; beta-mail.test.ts pins the copies to each other.
//
// SERVER-ONLY: this module imports the store (through its seam).
// Nothing client-side may import it.

import { removeBetaSignup } from "./store";
import { normalizeBetaEmail } from "./beta-signup-route";
import { escapeHtml, verifyUnsubscribeToken } from "./beta-mail";
import { betaMailSecret } from "./beta-mailer";

/** The one path all three servers answer on. `vite.config.ts` repeats
 *  this literal (the config cannot import this module at load time);
 *  beta-mail.test.ts pins the copies to each other. */
export const BETA_UNSUBSCRIBE_PATH = "/api/beta-unsubscribe";

export interface BetaUnsubscribeHttpResult {
  status: number;
  html: string;
}

const PAGE_STYLE = `
  body { font-family: system-ui, sans-serif; margin: 2rem auto; max-width: 26rem; padding: 0 1rem; background: #0b0e14; color: #e6e9ef; }
  h1 { font-size: 1.25rem; }
  .muted { color: #8b94a7; font-size: .9rem; line-height: 1.55; }
  a { color: #f5a623; }
`;

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>The Unbound — ${escapeHtml(title)}</title>
<style>${PAGE_STYLE}</style>
</head>
<body>
${body}
</body>
</html>`;
}

function offTheListPage(email: string): string {
  return page(
    "Off the list",
    `<h1>You're off the list</h1>
<p class="muted">${escapeHtml(email)} will not receive the beta updates any more.</p>
<p class="muted">Changed your mind? The door is still open at
<a href="https://theunboundgame.com">theunboundgame.com</a> — sign up again any time.</p>`,
  );
}

function badLinkPage(): string {
  return page(
    "That link doesn't check out",
    `<h1>That link doesn't check out</h1>
<p class="muted">Nothing was changed. The unsubscribe link in the newest letter
always works — or write to the team from the address you signed up with.</p>`,
  );
}

function notSetUpPage(): string {
  return page(
    "Mail isn't set up yet",
    `<h1>Mail isn't set up yet</h1>
<p class="muted">The update letters are not flowing yet, so there is nothing to
unsubscribe from. When they start, every letter carries a working link.</p>`,
  );
}

/**
 * Handle one unsubscribe click. Never throws: a store failure becomes a
 * 500 page, a bad token a 400 page, and neither pretends a removal
 * happened.
 */
export async function handleBetaUnsubscribeRequest(input: {
  search: string;
  env?: NodeJS.ProcessEnv;
  /** Test seam; production passes nothing and the real store is used. */
  remove?: (email: string) => Promise<{ removed: boolean }>;
}): Promise<BetaUnsubscribeHttpResult> {
  const params = new URLSearchParams(input.search.startsWith("?") ? input.search.slice(1) : input.search);
  const email = normalizeBetaEmail(params.get("e"));
  const token = params.get("t") ?? "";
  if (!email || !token) return { status: 400, html: badLinkPage() };
  const secret = betaMailSecret(input.env ?? process.env);
  if (!secret) return { status: 500, html: notSetUpPage() };
  if (!verifyUnsubscribeToken(email, token, secret)) {
    return { status: 400, html: badLinkPage() };
  }
  const remove = input.remove ?? removeBetaSignup;
  try {
    await remove(email);
    return { status: 200, html: offTheListPage(email) };
  } catch (err) {
    console.error(`[beta-unsubscribe] store failure: ${(err as Error)?.message ?? err}`);
    return {
      status: 500,
      html: page(
        "Something went wrong",
        `<h1>Something went wrong</h1>
<p class="muted">The list could not be reached just now. Try the link again in a little while.</p>`,
      ),
    };
  }
}

/** Response for whichever server called the handler. */
export function betaUnsubscribeResponse(result: BetaUnsubscribeHttpResult): Response {
  return new Response(result.html, {
    status: result.status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}
