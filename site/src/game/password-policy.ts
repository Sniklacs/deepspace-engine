// PASSWORD POLICY (owner ruling, Oct 24 2026): a password is settable only
// when it is AT LEAST 12 CHARACTERS and carries AT LEAST ONE CAPITAL LETTER,
// ONE NUMBER, and ONE SPECIAL CHARACTER.
//
// This module is the ONE definition of the policy, shared by both layers:
//   • the server (game/auth.ts) enforces it at every password-SET door — a
//     rejection names exactly what is missing, never a bare "invalid";
//   • the client (routes/play.tsx AuthScreen) mirrors the same checks so the
//     form can show the requirements up front and tick them off live.
// It is deliberately pure and dependency-free so the client bundle can import
// it without dragging in server-only code.
//
// SCOPE (no-nerf spirit): the policy binds passwords AS THEY ARE SET from the
// ruling on. Signing in never consults it — an account created under the old
// 4-character minimum keeps signing in with the password it has; nobody is
// force-reset.

export const PASSWORD_MIN_LENGTH = 12;

/** The four ways a candidate password can fall short, in display order. */
export type PasswordIssue = "short" | "capital" | "number" | "special";

/** Every requirement `password` fails, in display order. Empty = compliant. */
export function passwordIssues(password: string): PasswordIssue[] {
  const issues: PasswordIssue[] = [];
  if (password.length < PASSWORD_MIN_LENGTH) issues.push("short");
  if (!/[A-Z]/.test(password)) issues.push("capital");
  if (!/[0-9]/.test(password)) issues.push("number");
  if (!/[^A-Za-z0-9]/.test(password)) issues.push("special");
  return issues;
}

/** True when `password` may be set under the policy. */
export function passwordComplies(password: string): boolean {
  return passwordIssues(password).length === 0;
}

/** The English name of one unmet requirement, as it reads in a list of what
 *  is missing ("still needs: at least 12 characters, a capital letter, …"). */
export const PASSWORD_ISSUE_NAMES: Record<PasswordIssue, string> = {
  short: `at least ${PASSWORD_MIN_LENGTH} characters`,
  capital: "a capital letter",
  number: "a number",
  special: "a special character",
};

/**
 * The server-side rejection for a non-compliant password: names EXACTLY what
 * is missing (owner: never a bare "invalid password"). Null when compliant.
 */
export function passwordPolicyError(password: string): string | null {
  const issues = passwordIssues(password);
  if (issues.length === 0) return null;
  const missing = issues.map((i) => PASSWORD_ISSUE_NAMES[i]).join(", ");
  return `That password doesn't meet the policy yet — still missing: ${missing}.`;
}
