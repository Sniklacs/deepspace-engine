// reinforce-call.ts — CALL FOR REINFORCEMENTS (owner 2026-11-11).
//
// The broadcast's chat shape. A chat message is a plain body (the chat
// model is deliberately tiny — an author, a body, a language, a
// moment), so the call carries its JOIN payload as a strict marker
// segment inside the body, the same trick coordinate chips already
// ride (splitCoordSegments in globe-coords.ts): a format only this
// builder writes, parsed strictly, so ordinary chat text can never
// accidentally grow a Join button.
//
//   ⟦rf1|<place>|<fight>⟧            — place + who is fighting
//   ⟦rf1|<place>|<fight>|<lat,lon>⟧  — with globe coords, when the
//                                       calling surface knows them
//
// The card the renderer draws from the marker states the travel truth
// in plain words: GOING SOLO IS TRAVELING the whole way — real
// distance, real time. (The one sanctioned exception is the rally
// jump: travel physically to the muster point, and at zero the rally
// jumps everyone who made it, together — Hans's ruling, same night.)
// The JOIN card carries three doors: GO BY YOURSELF (real today),
// JOIN THE RALLY and CREATE A RALLY — Hans laid the rally system's
// design out the same night, but no rally record exists in the game
// yet, so those two doors stand honest about the gap instead of
// inventing a backend (see components/chat/ReinforceCallCard.tsx).

export interface ReinforceCall {
  /** Where the fight is (the battle/place name as the caller knows it). */
  place: string;
  /** Who is fighting whom ("A vs B"). */
  fight: string;
  /** Globe coords when the calling surface knows them. */
  lat?: number;
  lon?: number;
}

const MARK = "⟦rf1|";
const END = "⟧";

function cleanField(s: string): string {
  return s.replace(/[|⟦⟧\n\r]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

/** The full chat body for one call: a human headline + the marker. */
export function buildReinforceBody(headline: string, call: ReinforceCall): string {
  const place = cleanField(call.place);
  const fight = cleanField(call.fight);
  const coords =
    typeof call.lat === "number" && typeof call.lon === "number" && Number.isFinite(call.lat) && Number.isFinite(call.lon)
      ? `|${call.lat.toFixed(4)},${call.lon.toFixed(4)}`
      : "";
  return `${headline}\n${MARK}${place}|${fight}${coords}${END}`;
}

/** Parse a message body into its call payload, or null when the body
 *  carries no well-formed marker. Strict on purpose: the marker must
 *  be the builder's own shape. */
export function parseReinforceCall(body: string): (ReinforceCall & { headline: string }) | null {
  const at = body.indexOf(MARK);
  if (at < 0) return null;
  const close = body.indexOf(END, at);
  if (close < 0) return null;
  const inner = body.slice(at + MARK.length, close);
  const parts = inner.split("|");
  if (parts.length < 2 || parts.length > 3) return null;
  const place = parts[0].trim();
  const fight = parts[1].trim();
  if (!place || !fight) return null;
  let lat: number | undefined;
  let lon: number | undefined;
  if (parts.length === 3) {
    const m = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(parts[2].trim());
    if (!m) return null;
    lat = Number(m[1]);
    lon = Number(m[2]);
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  }
  const headline = body.slice(0, at).trim();
  return { place, fight, ...(lat !== undefined ? { lat, lon } : {}), headline };
}
