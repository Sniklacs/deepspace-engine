// standard-commands.ts — THE STANDARD COMMAND LIST (owner 2026-11-11).
//
// The seed/floor under the player's personal book: every standard order
// the ear knows, each with the canonical spoken form and one short line
// saying what it does. The PARSER (voice-command.ts) is the truth for
// what parses — this list is its display face, read by the Commands
// window (part C) and the "Your Commands" builder (part B) so both
// surfaces read ONE list, never two copies that can drift.
//
// Say a squad's name (or "all squads") before the order to choose who
// hears it; with no name, the selected squad takes it.

export interface StandardCommand {
  id: string;
  /** Canonical spoken form, catalogue key + English fallback. */
  sayKey: string;
  sayFallback: string;
  /** One short line: what the order does. */
  doesKey: string;
  doesFallback: string;
}

export const STANDARD_COMMANDS: readonly StandardCommand[] = [
  { id: "commands", sayKey: "cmd.say.commands", sayFallback: "“Commands” / “Help”", doesKey: "cmd.does.commands", doesFallback: "Opens this list — every command in the game." },
  { id: "move", sayKey: "cmd.say.move", sayFallback: "“Squad 1, advance 20 paces”", doesKey: "cmd.does.move", doesFallback: "Moves the squad that many paces (north, south, east or west)." },
  { id: "fallback", sayKey: "cmd.say.fallback", sayFallback: "“Squad 1, fall back”", doesKey: "cmd.does.fallback", doesFallback: "Pulls the squad back toward your lines. Always allowed — even mid-fight." },
  { id: "hold", sayKey: "cmd.say.hold", sayFallback: "“Squad 1, hold”", doesKey: "cmd.does.hold", doesFallback: "Plants the squad where it stands until you order otherwise." },
  { id: "cover", sayKey: "cmd.say.cover", sayFallback: "“Squad 2, cover Squad 1”", doesKey: "cmd.does.cover", doesFallback: "The squad repositions onto the covered squad and follows it." },
  { id: "fireFree", sayKey: "cmd.say.fireFree", sayFallback: "“Squad 1, weapons free”", doesKey: "cmd.does.fireFree", doesFallback: "Fire at will on any enemy in range." },
  { id: "returnFire", sayKey: "cmd.say.returnFire", sayFallback: "“Squad 1, return fire”", doesKey: "cmd.does.returnFire", doesFallback: "Hold fire until fired upon — then answer." },
  { id: "follow", sayKey: "cmd.say.follow", sayFallback: "“Squad 1, follow the enemy”", doesKey: "cmd.does.follow", doesFallback: "Pursues the enemy — the one you marked, else the nearest — and keeps following as they flee." },
  { id: "advanceFire", sayKey: "cmd.say.advanceFire", sayFallback: "“Squad 1, advance and fire”", doesKey: "cmd.does.advanceFire", doesFallback: "Advances into weapons range, then opens fire." },
  { id: "charge", sayKey: "cmd.say.charge", sayFallback: "“Squad 1, charge the line”", doesKey: "cmd.does.charge", doesFallback: "Full close on the enemy line to break through. Commits the squad." },
  { id: "allSquads", sayKey: "cmd.say.allSquads", sayFallback: "“All squads, charge the line”", doesKey: "cmd.does.allSquads", doesFallback: "Any order above, spoken to every squad at once." },
  { id: "helm", sayKey: "cmd.say.helm", sayFallback: "“Take the helm” / “Show the map”", doesKey: "cmd.does.helm", doesFallback: "Helm orders: hand the helm to your Escort, take it back, switch view, work the radar." },
  { id: "reinforce", sayKey: "cmd.say.reinforce", sayFallback: "“Call for reinforcements”", doesKey: "cmd.does.reinforce", doesFallback: "A broadcast, not an order: the call goes over comms, into world chat and your alliance chat, with a Join card. It cannot be called in the Arena — the Arena stands alone." },
];
