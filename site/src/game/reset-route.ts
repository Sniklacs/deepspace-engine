// THE RESET PAGE — where a mailed reset link lands (Nov 6 2026).
//
//   GET  /reset-password?token=<token>   → the set-a-new-password form
//   POST /reset-password (form fields)   → the deed, then a plain result
//
// It is a raw server page in the owner readout's style — no client JS,
// no app shell — for the same reason /owner is: the page must work for a
// player who is LOCKED OUT of the game, possibly on a borrowed browser,
// and it must answer with a form instead of rendering the app. The token
// travels in the query and a hidden field; only its hash is ever stored
// (password-reset.ts), and spending it revokes every session the account
// holds.
//
// WHO CALLS IT. `serve.ts`, the Vite dev-server middleware in
// `vite.config.ts`, and `vercel-entry.ts`, on the same path constant,
// wired like the owner readout because transport answers here.
//
// SERVER-ONLY: this module reaches the store through password-reset.ts.
// Nothing client-side may import it.

import { RESET_PASSWORD_PATH, confirmPasswordReset } from "./password-reset";
import { escapeHtml } from "./owner-route";

export { RESET_PASSWORD_PATH };

export interface ResetHttpResult {
  status: number;
  html: string | null;
}

const PAGE_STYLE = `
  body { font-family: system-ui, sans-serif; margin: 2rem auto; max-width: 26rem; padding: 0 1rem; background: #0b0e14; color: #e6e9ef; }
  h1 { font-size: 1.25rem; }
  label { display: block; margin-top: 1rem; font-size: .9rem; color: #b9c0cf; }
  input { width: 100%; box-sizing: border-box; margin-top: .3rem; padding: .55rem .7rem; border-radius: .5rem; border: 1px solid #26304a; background: #000; color: #fff; }
  button { margin-top: 1.25rem; width: 100%; padding: .65rem; border: 0; border-radius: .5rem; background: #f5a623; color: #000; font-weight: 700; cursor: pointer; }
  .muted { color: #8b94a7; font-size: .85rem; }
  .err { color: #f87171; font-size: .95rem; }
  a { color: #f5a623; }
`;

function page(body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>The Unbound — Reset password</title>
<style>${PAGE_STYLE}</style>
</head>
<body>
${body}
</body>
</html>`;
}

/** The set-a-new-password form. `error` re-renders it with the refusal
 *  named — the token field rides along so a retry needs no new link
 *  (a policy refusal never consumes the token; password-reset.ts). */
export function renderResetForm(input: { token: string; error?: string }): string {
  return page(`
<h1>Reset your password</h1>
<p class="muted">Your new password needs at least 12 characters, a capital letter, a number, and a special character. Setting it signs your account out on every device.</p>
${input.error ? `<p class="err">${escapeHtml(input.error)}</p>` : ""}
<form method="POST" action="${RESET_PASSWORD_PATH}">
  <label>Reset code
    <input name="token" value="${escapeHtml(input.token)}" autocomplete="off" ${input.token ? "readonly" : ""}>
  </label>
  <label>New password
    <input name="password" type="password" autocomplete="new-password">
  </label>
  <label>Type it again
    <input name="confirm" type="password" autocomplete="new-password">
  </label>
  <button type="submit">Set new password</button>
</form>
<p class="muted">No code? Ask for a fresh one from the login screen's “Forgot password?” door. Links expire in 1 hour and work once.</p>
`);
}

export function renderResetDone(): string {
  return page(`
<h1>Password changed</h1>
<p>Your account has been signed out everywhere. Log in with your new password to return to your colonies.</p>
<p><a href="/">Back to the game</a></p>
`);
}

/**
 * Handle one reset-page request. GET renders the form (token prefilled
 * from the query, never judged — judging happens only at the spend).
 * POST reads the form body (token, password, confirm) and spends it.
 */
export async function handleResetPasswordRequest(input: {
  method: string;
  token?: string | null;
  rawBody?: string;
  /** Test seam; production spends through the real reset engine. */
  confirm?: typeof confirmPasswordReset;
}): Promise<ResetHttpResult> {
  if (input.method === "GET") {
    return { status: 200, html: renderResetForm({ token: input.token ?? "" }) };
  }
  if (input.method !== "POST") return { status: 405, html: null };
  const fields = new URLSearchParams(input.rawBody ?? "");
  const token = fields.get("token") ?? "";
  const password = fields.get("password") ?? "";
  const confirm = fields.get("confirm") ?? "";
  if (password !== confirm) {
    return {
      status: 200,
      html: renderResetForm({ token, error: "The two passwords don't match — type the new one twice, the same both times." }),
    };
  }
  const spend = input.confirm ?? confirmPasswordReset;
  const res = await spend({ token, newPassword: password });
  if (!res.ok) {
    return { status: 200, html: renderResetForm({ token, error: res.error ?? "That reset couldn't be completed." }) };
  }
  return { status: 200, html: renderResetDone() };
}

/** Response for whichever server called the handler. */
export function resetPasswordResponse(result: ResetHttpResult): Response {
  if (result.html === null) {
    return new Response(null, { status: result.status, headers: { "cache-control": "no-store" } });
  }
  return new Response(result.html, {
    status: result.status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
