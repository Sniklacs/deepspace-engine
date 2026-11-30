// PIN STABILITY PROBE — third read on the pin question. The pick
// resolves client-side in an effect after mount (SSR default = #1),
// so both a first-non-null read and a single fixed-time read can lie.
// This probe samples data-variant every 600ms for up to 25s per pin
// and reports the SETTLED value (3 consecutive equal samples) + trace.
// Run: cd site && bun flow-check/prod-merge-pinprobe2.mjs
import { spawn } from "node:child_process";
import { rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = 4595;
const BASE = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "watchers-beta", WORLD_NAME: "The Shattered Academies", RACE_LOCK: "watchers", WORLD_TAGLINE: "The Watchers debug world — the beta test bed. This world belongs to the Fallen Teachers, and only Watcher colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-prodmerge-pins2";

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
const variantOf = () => evaluate(page, `(() => { const el = document.querySelector('[data-testid="landing-collage"]'); return el ? el.getAttribute('data-variant') : null; })()`).catch(() => null);
async function dismissLangGate() {
  const gate = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="lang-continue"]'); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`).catch(() => null);
  if (gate) { try { await tap(page, gate.x, gate.y); } catch {} await sleep(1500); }
  return !!gate;
}
async function settled(path) {
  await page.send("Page.navigate", { url: `${BASE}${path}` });
  const trace = [];
  let last = null, run = 0, settledVal = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 25000) {
    await dismissLangGate();
    const v = await variantOf();
    trace.push(v);
    if (v && v === last) { run += 1; if (run >= 3) { settledVal = v; break; } }
    else { last = v; run = v ? 1 : 0; }
    await sleep(600);
  }
  console.log(`SETTLE ${path} -> ${settledVal} (${Date.now() - t0}ms) trace: ${trace.map((x) => x ?? "∅").join(" | ")}`);
  return settledVal;
}
const p1 = await settled("/?collage=1");
const p2 = await settled("/?collage=2");
const p3 = await settled("/?collage=3");
const ok = p1 === "shattered-world" && p2 === "fleet-ascendant" && p3 === "first-boots";
console.log(`PINSTABLE: 1=${p1} 2=${p2} 3=${p3} -> ${ok ? "PASS" : "FAIL"}`);
process.exit(ok ? 0 : 1);
