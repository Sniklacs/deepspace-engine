// SEED PROBE — does a module-layer save edit survive a live session?
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { launchChrome, CDP, attachPage, evaluate, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = 4797;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "x", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-stitch";
const SAVE = `${SITE_DIR}/data/saves/stitchcrew376776.json`;

const readTechs = () => {
  const d = JSON.parse(readFileSync(SAVE, "utf8"));
  const g = d.games[d.activeGameId];
  return { techs: g.techsResearched ?? [], hero: g.earnedHeroes?.[0]?.id ?? g.leaders?.[0]?.id };
};
console.log("before:", JSON.stringify(readTechs()));

const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 30 && !up; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("server never came up"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(2500);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await page.send("Page.navigate", { url: `https://${WORLD_HOST}/play` });
await sleep(30000);
const gate0 = await evaluate(page, `document.body.innerText.includes("Gravimetrics I in the Lab")`).catch(() => "eval-failed");
console.log("in game; body has scan-gate text (irrelevant off-ground):", gate0);

// Seed NOW, under the live session.
{
  const d = JSON.parse(readFileSync(SAVE, "utf8"));
  const g = d.games[d.activeGameId];
  g.techsResearched = [...new Set([...(g.techsResearched ?? []), "gravimetric_1", "gravimetric_2", "gravimetric_3"])];
  const heroId = g.earnedHeroes?.[0]?.id ?? g.leaders?.[0]?.id;
  g.vehicleFits = g.vehicleFits ?? {};
  g.vehicleFits.ship = { ...(g.vehicleFits.ship ?? {}), engineerId: heroId };
  g.mechSkills = { ...(g.mechSkills ?? {}), [heroId]: { xp: 450 } };
  writeFileSync(SAVE, JSON.stringify(d));
  console.log("seeded; hero:", heroId);
}
for (let i = 1; i <= 4; i++) {
  await sleep(5000);
  console.log(`+${i * 5}s file techs:`, JSON.stringify(readTechs().techs.filter((t) => t.includes("grav"))));
}
await evaluate(page, `location.reload()`);
await sleep(25000);
console.log("after reload, file techs:", JSON.stringify(readTechs().techs.filter((t) => t.includes("grav"))));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(0);
