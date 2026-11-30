// ANNOUNCE — the completion-announcement plan (owner 2026-10-24: "we need
// freaking notifications — BAD. We need ding ding ding ding ding").
//
// The diagnosis from his own session: things finish IN SILENCE — a team
// comes home, a study lands, a tier stands — and the world feels dead
// between taps. This module is the decision half of the fix; game/sound.ts
// (ding/tick) and the reports bell are the two channels that carry it out.
//
// THE RULES (the announcement layer's whole law):
//   • COLLAPSE — one state diff produces ONE sound, however many events it
//     carries. A burst of simultaneous completions is one ding + the flags,
//     never a machine-gun of dings.
//   • DING vs TICK — any report-carrying completion earns the warm arrival
//     ding. Mail alone earns the softer tick: mail's flag is its own badge
//     and its text is the message itself, so it announces more quietly.
//   • DUAL-CHANNEL — sound AND sight, each complete alone. The sight half
//     is the persistent flag (reports bell unread count / mailbox badge),
//     which waits until the player's own tap clears it; the sound half is
//     governed by the same mute as every other sound in the game, so a
//     muted player loses the ding and nothing else.
//   • WATCHING SUPPRESSES — a player already looking at the surface the
//     flag lives on doesn't need its sound (the chat chime's precedent in
//     chat-store.ts). Callers pass what is being watched; the plan still
//     counts the events so the list itself updates.
import type { ReportEvent } from "./report-events";

export type AnnounceSound = "ding" | "tick" | null;

export interface AnnouncePlan {
  /** the ONE sound this batch earns (null = stay quiet). */
  sound: AnnounceSound;
  /** events that join the Reports list (their flag = the bell's count). */
  listed: ReportEvent[];
  /** how many mail arrivals rode along (flagged by the mailbox badge). */
  mailArrivals: number;
}

export interface AnnounceWatch {
  /** the Reports sheet is open — its arrivals are being seen land. */
  reportsOpen?: boolean;
  /** the Mailbox sheet is open — its arrivals are being seen land. */
  mailboxOpen?: boolean;
}

/** Plan the announcement for one batch of resolved events (one state diff). */
export function planAnnouncement(events: ReportEvent[], watch: AnnounceWatch = {}): AnnouncePlan {
  const listed = events.filter((e) => e.inReports !== false);
  const mailArrivals = events.length - listed.length;
  let sound: AnnounceSound = null;
  if (listed.length > 0) {
    sound = watch.reportsOpen ? null : "ding";
    // Mail riding a ding batch adds no second sound — one batch, one voice.
  } else if (mailArrivals > 0) {
    sound = watch.mailboxOpen ? null : "tick";
  }
  return { sound, listed, mailArrivals };
}
