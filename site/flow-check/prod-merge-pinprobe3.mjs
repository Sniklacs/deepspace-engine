// PIN READ — production's own probe pattern (from probe-variant.mjs):
// navigate -> sleep 3000 -> tap lang gate if present -> sleep 2500 ->
// single read. Applied to pins 1 and 3 (pin 2 already proven in the
// merge drive; pin 4 fallback already proven). Fresh profile.
// Run: cd site && bun flow-check/prod-merge-pinprobe3.mjs
import { spawn } from "node:child_process";
import { rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-prod-merge/", import.meta.url).pathname;
const PORT = 4596;
const BASE = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "watchers-beta", WORLD_NAME: "The Shattered Academies", RACE_LOCK: "watchers", WORLD_TAGLINE: "The Watchers debug world — the beta test bed. This world belongs to the Fallen Teachers, and only Watcher colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-prodmerge-pins3";

await rm(PROFILE, { recursive: true, force: true });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
process.on("exit", () => { try { serverProc.kill("SIGKILL"); } catch {} });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${BASE}/api/health`); up = r.ok; } catch { await sleep(1000); } }
if (!up) { console.error("dist server never came up"); process.exit(2); }

const { proc, wsUrl } = await launchChrome(PROFILE, {});
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 390, height: 844, dpr: 1 });

async function probe(path) {
  await page.send("Page.navigate", { url: `${BASE}${path}` });
  await sleep(3000);
  const gate = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="lang-continue"]'); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`).catch(() => null);
  if (gate) { await tap(page, gate.x, gate.y); await sleep(2500); }
  const v = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="landing-collage"]'); return el ? el.getAttribute('data-variant') : null; })()`).catch(() => null);
  console.log(`PROBE ${path} -> variant=${v}`);
  return v;
}
const p1 = await probe("/?collage=1");
try { await screenshot(page, `${SHOTS}/pinprobe3-1.png`); } catch {}
const p3 = await probe("/?collage=3");
try { await screenshot(page, `${SHOTS}/pinprobe3-3.png`); } catch {}
const ok = p1 === "shattered-world" && p3 === "first-boots";
console.log(`PINREAD: 1=${p1} 3=${p3} -> ${ok ? "PASS" : "FAIL"}`);
process.exit(ok ? 0 : 1);
