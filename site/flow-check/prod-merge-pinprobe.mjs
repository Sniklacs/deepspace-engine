// PIN RE-PROBE — poll-based follow-up to prod-merge-drive's pin leg.
// The drive read data-variant once at ~3s and pins 1/3 read null while
// pin 2 resolved; screenshots for those two loads failed in the same
// moments (transitional page state). This probe polls for the collage
// element (up to 20s per pin) to decide probe-defect vs product-defect.
// Run: cd site && bun flow-check/prod-merge-pinprobe.mjs
import { spawn } from "node:child_process";
import { rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-prod-merge/", import.meta.url).pathname;
const PORT = 4594;
const BASE = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "watchers-beta", WORLD_NAME: "The Shattered Academies", RACE_LOCK: "watchers", WORLD_TAGLINE: "The Watchers debug world — the beta test bed. This world belongs to the Fallen Teachers, and only Watcher colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-prodmerge-pins";

await rm(PROFILE, { recursive: true, force: true });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
process.on("exit", () => { try { serverProc.kill("SIGKILL"); } catch {} });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${BASE}/api/health`); up = r.ok; } catch { await sleep(1000); } }
if (!up) { console.error("dist server never came up (dist from the merge drive build must exist)"); process.exit(2); }

const { proc, wsUrl } = await launchChrome(PROFILE, {});
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 390, height: 844, dpr: 1 });
const variantOf = () => evaluate(page, `(() => { const el = document.querySelector('[data-testid="landing-collage"]'); return el ? el.getAttribute('data-variant') : null; })()`).catch(() => null);
async function dismissLangGate() {
  const gate = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="lang-continue"]'); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`).catch(() => null);
  if (gate) { try { await tap(page, gate.x, gate.y); } catch {} await sleep(2000); }
}
const results = [];
for (const n of [1, 2, 3, 4]) {
  await page.send("Page.navigate", { url: `${BASE}/?collage=${n}` });
  const t0 = Date.now();
  let v = null;
  while (Date.now() - t0 < 20000 && !v) {
    await dismissLangGate();
    v = await variantOf();
    if (!v) await sleep(500);
  }
  const ms = Date.now() - t0;
  console.log(`PIN ${n} -> variant=${v} after ${ms}ms`);
  results.push({ n, v, ms });
  if (n === 1 || n === 3) { try { await screenshot(page, `${SHOTS}/pinprobe-${n}.png`); } catch {} }
}
const set = new Set(results.filter((r) => r.n <= 3).map((r) => r.v));
const ok = set.size === 3 && results.every((r) => !!r.v) && set.has(results.find((r) => r.n === 4)?.v);
console.log(`PINPROBE: pins 1-3 distinct=${set.size === 3} all-resolved=${results.every((r) => !!r.v)} pin4-in-set=${set.has(results.find((r) => r.n === 4)?.v)} -> ${ok ? "PASS" : "FAIL"}`);
process.exit(ok ? 0 : 1);
