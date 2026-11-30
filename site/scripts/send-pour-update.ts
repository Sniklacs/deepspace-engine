// SEND THE POUR UPDATE — the pour recipe's last step (Nov 29 2026).
//
// Hans's ruling: the update email is AUTO-LINKED to the pour — when a
// pour goes through, its update goes out to every email on the beta
// list. This script is that link. The pour recipe gains ONE line after
// the fleet DONE line:
//
//   cd site && bun run scripts/send-pour-update.ts
//
// What it does:
//   1. Reads the shipped backlog (beta-updates/BACKLOG.md) and the sent
//      ledger beside it (beta-updates/sent-ledger.json).
//   2. Picks the newest entry the ledger has never seen. The nine seed
//      entries are pre-recorded as "welcome-digest" — they ride the
//      welcome letter, so the first pour send is the first NEW entry
//      appended after launch.
//   3. Sends it to the whole list through beta-mailer.ts (Resend).
//   4. Records the entry in the ledger ONLY when at least one letter
//      actually went out — so a re-run never double-sends, and a failed
//      or unconfigured run leaves the entry ready for the next pour.
//
// Honesty gates, by design:
//   • RESEND_API_KEY unset → prints NOT CONFIGURED, sends nothing,
//     marks nothing, exits 0. Mail setup must never fail a pour.
//   • Empty list or every send refused → sends nothing countable,
//     marks nothing, says so.
//   • --dry-run prints the entry that would go out and touches nothing.
//
// After a real send, COMMIT the updated sent-ledger.json with the pour
// record — the ledger is the idempotency, and it lives in git like the
// rest of the pour's evidence.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  betaEntryId,
  emptyBetaSentLedger,
  parseBacklogMarkdown,
  pickNextUnsentEntry,
  type BetaSentLedger,
} from "../src/game/beta-mail";
import { betaMailConfigured, sendBetaUpdateToList } from "../src/game/beta-mailer";

const SITE_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function argValue(flag: string): string | null {
  const i = process.argv.indexOf(flag);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : null;
}

const dryRun = process.argv.includes("--dry-run");
const backlogPath = argValue("--backlog") ?? join(SITE_ROOT, "beta-updates", "BACKLOG.md");
const ledgerPath = argValue("--ledger") ?? join(SITE_ROOT, "beta-updates", "sent-ledger.json");

const entries = parseBacklogMarkdown(readFileSync(backlogPath, "utf8"));
const ledger: BetaSentLedger = existsSync(ledgerPath)
  ? (JSON.parse(readFileSync(ledgerPath, "utf8")) as BetaSentLedger)
  : emptyBetaSentLedger();

const entry = pickNextUnsentEntry(entries, ledger);
if (!entry) {
  console.log("[pour-update] nothing to send — every backlog entry is already accounted for.");
  process.exit(0);
}

console.log(`[pour-update] next entry: ${entry.date} — ${entry.title}`);

if (dryRun) {
  console.log("[pour-update] --dry-run: nothing sent, ledger untouched.");
  process.exit(0);
}

if (!betaMailConfigured()) {
  console.log(
    "[pour-update] NOT CONFIGURED — RESEND_API_KEY is not set. Nothing sent, entry left unmarked.",
  );
  process.exit(0);
}

const summary = await sendBetaUpdateToList({ entry });
console.log(
  `[pour-update] list: ${summary.recipients} · sent: ${summary.sent} · failed: ${summary.failed}`,
);

if (summary.sent < 1) {
  console.log("[pour-update] no letter went out — entry left unmarked for the next pour.");
  process.exit(0);
}

ledger.sent[betaEntryId(entry)] = {
  at: new Date().toISOString(),
  via: "pour",
  recipients: summary.sent,
  failed: summary.failed,
};
writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2) + "\n");
console.log(`[pour-update] ledger marked. Commit ${ledgerPath} with the pour record.`);
