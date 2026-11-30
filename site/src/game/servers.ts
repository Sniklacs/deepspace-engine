import type { RaceId } from "./types";

/**
 * The known Unbound servers. The server-select UI pings each one's
 * /api/health and shows a green/red status light; the intro sequence
 * sends the player to the picked world's url — these are the addresses
 * players TRAVEL by, so they name the public DOMAIN addresses (Nov 10
 * 2026 domain move). The Draconians TEST world has no domain address
 * and keeps its vercel.app host deliberately.
 *
 * `status: "live"` — deployed and expected to respond.
 * `status: "soon"` — planned but not yet deployed; shown greyed out.
 */
export interface KnownServer {
  id: string;
  name: string;
  url: string;
  raceId: RaceId;
  raceName: string;
  description: string;
  status: "live" | "soon";
}

/**
 * The Draconians deployment is the TEST world. Wherever worlds are
 * offered as doors — above all on the portal hub — it is labelled TEST,
 * never blurred with the live worlds (owner grades production while
 * hunting for TEST; Nov 12 2026 hub rebuild).
 */
export const TEST_SERVER_ID = "draconians-world";

export function isTestServer(server: KnownServer): boolean {
  return server.id === TEST_SERVER_ID;
}

export const KNOWN_SERVERS: KnownServer[] = [
  {
    id: "watchers-beta",
    name: "The Shattered Academies",
    url: "https://theunboundgame.com",
    raceId: "watchers",
    raceName: "Watchers",
    description: "The beta test bed — the Fallen Teachers' world.",
    status: "live",
  },
  {
    id: "draconians-world",
    name: "The Ashen Wastes",
    url: "https://the-unbound-draconians.vercel.app",
    raceId: "draconians",
    raceName: "Draconians",
    description: "Raid target practice — the Draconian test world.",
    status: "live",
  },
  {
    id: "grays-world",
    name: "The Gray Enclaves",
    url: "https://grays.theunboundgame.com",
    raceId: "grays",
    raceName: "Grays",
    description: "The Grays' world.",
    status: "live",
  },
  {
    id: "nephilim-world",
    name: "The Highlands",
    url: "https://nephilim.theunboundgame.com",
    raceId: "nephilim",
    raceName: "Nephilim",
    description: "The Nephilim's world.",
    status: "live",
  },
  {
    id: "anunnaki-world",
    name: "The Gilded Courts",
    url: "https://annunaki.theunboundgame.com",
    raceId: "anunnaki",
    raceName: "Annunaki",
    description: "The Annunaki's world.",
    status: "live",
  },
  {
    id: "ashtar-world",
    name: "The Accord",
    url: "https://ashtar.theunboundgame.com",
    raceId: "ashtar",
    raceName: "Ashtar",
    description: "The Ashtar's world.",
    status: "live",
  },
];
