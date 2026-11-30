// portal-build.test.ts — the portal hub build mode pins (Nov 12 2026).
//
// The hub is NOT a seventh world. These pins keep the build mode honest:
// build-vercel.sh's `portal` case must export the PORTAL_WORLD_ID identity
// with NO race lock (colonies are founded on the worlds, never here), and
// the six world cases must still be standing with their own identities —
// adding the hub must not disturb a single world build.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildWorldConfig } from "./world-config";
import { PORTAL_WORLD_ID } from "./site-origin";

const SITE_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const buildScript = readFileSync(join(SITE_ROOT, "build-vercel.sh"), "utf-8");

function caseBlock(script: string, name: string): string {
  const start = script.indexOf(`  ${name})`);
  if (start < 0) return "";
  const end = script.indexOf(";;", start);
  return script.slice(start, end);
}

describe("build-vercel.sh portal case", () => {
  test("the portal case exports the hub identity with no race lock", () => {
    const block = caseBlock(buildScript, "portal");
    expect(block).toContain(`export WORLD_ID="${PORTAL_WORLD_ID}"`);
    expect(block).toContain('export WORLD_NAME="The Portal"');
    expect(block).toContain('export RACE_LOCK="null"');
    expect(block).toContain('export DEBUG_WORLD="false"');
    expect(block).toContain("WORLD_TAGLINE=");
  });

  test("the six world cases still stand with their own identities", () => {
    const worlds: Array<[string, string]> = [
      ["draconians-world", "draconians"],
      ["watchers-beta", "watchers"],
      ["grays-world", "grays"],
      ["nephilim-world", "nephilim"],
      ["anunnaki-world", "anunnaki"],
      ["ashtar-world", "ashtar"],
    ];
    for (const [name, race] of worlds) {
      const block = caseBlock(buildScript, name);
      expect(block).toContain(`export WORLD_ID="${name}"`);
      expect(block).toContain(`export RACE_LOCK="${race}"`);
    }
  });
});

describe("the hub gate (no game on the portal)", () => {
  test("/play routes through the portal gate on a portal build", () => {
    const play = readFileSync(join(SITE_ROOT, "src", "routes", "play.tsx"), "utf-8");
    expect(play).toContain("IS_PORTAL_BUILD");
    expect(play).toContain("<PortalPlayGate />");
    expect(play).toContain("component: PlayRoute");
  });

  test("the gate offers every world's own door and labels TEST", () => {
    const gate = readFileSync(join(SITE_ROOT, "src", "components", "PortalPlayGate.tsx"), "utf-8");
    expect(gate).toContain("KNOWN_SERVERS");
    expect(gate).toContain("href={server.url}");
    expect(gate).toContain("isTestServer(server)");
    expect(gate).toContain('t("servers.testWorld"');
  });
});

describe("world-config factory (portal build env)", () => {
  test("builds the hub: portal id, no race lock, not a debug world", () => {
    const cfg = buildWorldConfig({
      WORLD_ID: PORTAL_WORLD_ID,
      WORLD_NAME: "The Portal",
      RACE_LOCK: "null",
      WORLD_TAGLINE:
        "The Unbound: Shatterlands — six live worlds, one war. Pick a world and claim your colony on its own ground.",
      DEBUG_WORLD: "false",
    });
    expect(cfg.worldId).toBe("portal");
    expect(cfg.worldName).toBe("The Portal");
    expect(cfg.raceLock).toBeNull();
    expect(cfg.debugWorld).toBe(false);
  });
});
