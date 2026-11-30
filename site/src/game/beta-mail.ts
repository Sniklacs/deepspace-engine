// BETA UPDATE MAIL — THE PURE CORE (owner Nov 29 2026: the update is
// auto-linked to the pour — "when the pour goes through, it bangs all
// of them").
//
// Everything in this module is pure data work: parse the backlog's
// markdown into entries, stamp each entry with a stable id, render one
// entry (or the whole backlog digest) into a plain, clean email, and
// sign/verify the per-subscriber unsubscribe tokens. No env, no store,
// no network — the sending glue lives in beta-mailer.ts, the welcome
// hook in beta-signup-route.ts, the door in beta-unsubscribe-route.ts,
// and the pour-time driver in scripts/send-pour-update.ts.
//
// THE CONTENT CONTRACT is the BACKLOG.md format (authored in
// ~/workspace/beta-updates/, shipped copy in site/beta-updates/):
//   ## <Month D, YYYY> — <Headline>
//   <optional intro paragraph lines>
//   - <bullet line>
// HTML comments (the INTERNAL header) are never part of an entry.
//
// Player-facing law, same as the backlog itself: shipped work only, no
// internal numbers, no build stamps, no pencils.

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/** The one public door every letter links to. */
export const GAME_URL = "https://theunboundgame.com";

/** The game's name, as the letters carry it. */
export const GAME_NAME = "THE UNBOUND";

/* ------------------------------------------------------------------ */
/* Entries                                                             */
/* ------------------------------------------------------------------ */

export type BetaMailBlock =
  | { kind: "p"; text: string }
  | { kind: "li"; text: string };

export interface BetaUpdateEntry {
  /** "November 29, 2026" — the part of the heading before the dash. */
  date: string;
  /** The headline after the dash. */
  title: string;
  /** Body in order: paragraphs and bullet lines. */
  blocks: BetaMailBlock[];
}

/**
 * Parse BACKLOG-format markdown into entries, newest first (the file's
 * own order). HTML comments are stripped first, so the INTERNAL header
 * can never leak into a letter. Lines that are not part of any entry
 * (the title, the seed note, `---` rules) are ignored.
 */
export function parseBacklogMarkdown(md: string): BetaUpdateEntry[] {
  const noComments = md.replace(/<!--[\s\S]*?-->/g, "");
  const entries: BetaUpdateEntry[] = [];
  let current: BetaUpdateEntry | null = null;
  for (const rawLine of noComments.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith("## ")) {
      const heading = line.slice(3).trim();
      const dash = heading.indexOf(" — ");
      current = {
        date: dash >= 0 ? heading.slice(0, dash).trim() : heading,
        title: dash >= 0 ? heading.slice(dash + 3).trim() : "",
        blocks: [],
      };
      entries.push(current);
      continue;
    }
    if (!current) continue;
    if (line === "" || line === "---") continue;
    if (line.startsWith("- ")) {
      current.blocks.push({ kind: "li", text: line.slice(2).trim() });
    } else if (line.startsWith("#")) {
      continue; // a stray heading of another level is not body copy
    } else {
      current.blocks.push({ kind: "p", text: line });
    }
  }
  return entries.filter((e) => e.blocks.length > 0);
}

/**
 * A stable id for one entry: the same entry always stamps the same id,
 * so the sent ledger can be idempotent across runs and machines. Keyed
 * on date + headline — a pour writes a new entry, never edits an old
 * one's heading.
 */
export function betaEntryId(entry: BetaUpdateEntry): string {
  return createHash("sha256").update(`${entry.date}\n${entry.title}`, "utf8").digest("hex");
}

/* ------------------------------------------------------------------ */
/* The sent ledger (pour hook)                                         */
/* ------------------------------------------------------------------ */

export interface BetaSentRecord {
  /** ISO timestamp of the send (or of the seeding). */
  at: string;
  /** How the entry went out: "pour" for a pour send, "welcome-digest"
   *  for the seed backlog (carried by the welcome letter, never
   *  pour-sent). */
  via: "pour" | "welcome-digest";
  /** Recipients the provider accepted (pour sends only). */
  recipients?: number;
  /** Recipients the provider refused (pour sends only). */
  failed?: number;
}

export interface BetaSentLedger {
  version: 1;
  sent: Record<string, BetaSentRecord>;
}

export function emptyBetaSentLedger(): BetaSentLedger {
  return { version: 1, sent: {} };
}

/**
 * The newest entry the ledger has never seen — the one a pour sends.
 * Entries ride newest-first, so the first unrecorded id wins. Null when
 * every entry is already accounted for (nothing to send).
 */
export function pickNextUnsentEntry(
  entries: BetaUpdateEntry[],
  ledger: BetaSentLedger,
): BetaUpdateEntry | null {
  for (const entry of entries) {
    if (!ledger.sent[betaEntryId(entry)]) return entry;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Unsubscribe tokens                                                  */
/* ------------------------------------------------------------------ */

/**
 * The unsubscribe token for one subscriber: an HMAC of the address
 * under the mail secret, so a link works only for the address it was
 * mailed to and cannot be forged or transplanted.
 */
export function unsubscribeToken(email: string, secret: string): string {
  return createHmac("sha256", secret).update(email.trim().toLowerCase(), "utf8").digest("hex");
}

/** Constant-time check of a presented token against the address. */
export function verifyUnsubscribeToken(email: string, token: string, secret: string): boolean {
  if (!email || !token || !secret) return false;
  const expected = unsubscribeToken(email, secret);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(token, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** The full unsubscribe link for one subscriber, as mailed. */
export function unsubscribeUrl(baseUrl: string, email: string, secret: string): string {
  const base = baseUrl.replace(/\/+$/, "");
  const e = encodeURIComponent(email.trim().toLowerCase());
  return `${base}/api/beta-unsubscribe?e=${e}&t=${unsubscribeToken(email, secret)}`;
}

/* ------------------------------------------------------------------ */
/* Rendering                                                           */
/* ------------------------------------------------------------------ */

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Markdown's bold markers, the only inline dressing the backlog uses. */
function stripBold(text: string): string {
  return text.replace(/\*\*([^*]+)\*\*/g, "$1");
}

function blockToText(block: BetaMailBlock): string {
  return block.kind === "li" ? `• ${stripBold(block.text)}` : stripBold(block.text);
}

function blockToHtml(block: BetaMailBlock): string {
  const inner = escapeHtml(stripBold(block.text));
  return block.kind === "li"
    ? `<li style="margin:0 0 8px 0;line-height:1.55;">${inner}</li>`
    : `<p style="margin:0 0 12px 0;line-height:1.6;">${inner}</p>`;
}

/** One entry's body as HTML: consecutive bullets group into one list. */
function blocksToHtml(blocks: BetaMailBlock[]): string {
  const out: string[] = [];
  let inList = false;
  for (const block of blocks) {
    if (block.kind === "li" && !inList) {
      out.push('<ul style="margin:0 0 12px 0;padding-left:20px;">');
      inList = true;
    }
    if (block.kind !== "li" && inList) {
      out.push("</ul>");
      inList = false;
    }
    out.push(blockToHtml(block));
  }
  if (inList) out.push("</ul>");
  return out.join("\n");
}

function blocksToText(blocks: BetaMailBlock[]): string {
  return blocks.map(blockToText).join("\n\n");
}

export interface RenderedBetaEmail {
  subject: string;
  html: string;
  text: string;
}

/** The shared shell: name header on top, the game link and the
 *  unsubscribe line at the foot. Plain, mobile-first, no images. */
function shell(input: {
  headline: string;
  bodyHtml: string;
  bodyText: string;
  unsubscribeUrl: string;
}): { html: string; text: string } {
  const html = [
    '<div style="margin:0 auto;max-width:560px;padding:24px 16px;font-family:Georgia,\'Times New Roman\',serif;color:#1c1a17;background:#ffffff;">',
    `<div style="font-size:13px;letter-spacing:3px;color:#8a6d2f;margin:0 0 4px 0;">${GAME_NAME}</div>`,
    `<h1 style="font-size:22px;line-height:1.3;margin:0 0 16px 0;">${escapeHtml(input.headline)}</h1>`,
    input.bodyHtml,
    `<p style="margin:20px 0 0 0;line-height:1.6;">Play at <a href="${GAME_URL}" style="color:#8a6d2f;">theunboundgame.com</a></p>`,
    `<p style="margin:24px 0 0 0;font-size:12px;line-height:1.5;color:#6b665e;">You are on the Early Access list for The Unbound. ` +
      `<a href="${escapeHtml(input.unsubscribeUrl)}" style="color:#6b665e;">Unsubscribe</a> and the letters stop.</p>`,
    "</div>",
  ].join("\n");
  const text = [
    GAME_NAME,
    "",
    input.headline,
    "",
    input.bodyText,
    "",
    `Play at ${GAME_URL}`,
    "",
    "You are on the Early Access list for The Unbound.",
    `Unsubscribe and the letters stop: ${input.unsubscribeUrl}`,
  ].join("\n");
  return { html, text };
}

/** Render one pour's update entry as its own letter. */
export function renderUpdateEmail(
  entry: BetaUpdateEntry,
  opts: { unsubscribeUrl: string },
): RenderedBetaEmail {
  const headline = entry.title ? `${entry.date} — ${entry.title}` : entry.date;
  const { html, text } = shell({
    headline,
    bodyHtml: blocksToHtml(entry.blocks),
    bodyText: blocksToText(entry.blocks),
    unsubscribeUrl: opts.unsubscribeUrl,
  });
  return { subject: `The Unbound — ${entry.title || entry.date}`, html, text };
}

/** Render the welcome letter: a short greeting, then the whole backlog
 *  digest — the living history a new subscriber lands in. */
export function renderWelcomeEmail(
  entries: BetaUpdateEntry[],
  opts: { unsubscribeUrl: string },
): RenderedBetaEmail {
  const intro =
    "You're on the list. The gates open soon, and beta players keep everything they buy. " +
    "Until then, this letter is how the work reaches you — every pour, as it lands. " +
    "Here is what has already shipped, newest first.";
  const bodyHtml = [
    `<p style="margin:0 0 20px 0;line-height:1.6;">${escapeHtml(intro)}</p>`,
    ...entries.map((entry) =>
      [
        `<h2 style="font-size:17px;line-height:1.35;margin:22px 0 10px 0;">${escapeHtml(
          entry.title ? `${entry.date} — ${entry.title}` : entry.date,
        )}</h2>`,
        blocksToHtml(entry.blocks),
      ].join("\n"),
    ),
  ].join("\n");
  const bodyText = [
    intro,
    "",
    ...entries.map((entry) =>
      [
        entry.title ? `${entry.date} — ${entry.title}` : entry.date,
        "",
        blocksToText(entry.blocks),
      ].join("\n"),
    ),
  ].join("\n\n");
  const { html, text } = shell({
    headline: "You're on the list",
    bodyHtml,
    bodyText,
    unsubscribeUrl: opts.unsubscribeUrl,
  });
  return { subject: "The Unbound — you're on the list", html, text };
}
